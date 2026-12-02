import { LIVE_ACTIVITIES_THEME_CSS } from './live-activities-theme.js';

export const LIVE_ACTIVITIES_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.la-root) { margin: 0; } }
${LIVE_ACTIVITIES_THEME_CSS}
@layer base-layout {
  .la-root, .la-root *, .la-root *::before, .la-root *::after { box-sizing: border-box; }
  .la-root {
    --kw-bg: var(--la-bg); --kw-surface: var(--la-panel); --kw-surface-elevated: var(--la-raised);
    --kw-ink: var(--la-ink); --kw-ink-muted: var(--la-muted); --kw-border: var(--la-line);
    --kw-accent: var(--la-accent); --kw-accent-ink: var(--la-accent-ink);
    --kw-font-sans: var(--la-font-body); --kw-font-mono: var(--la-font-mono);
    --kw-dock-hover-bg: transparent; --kw-dock-segment-bg: var(--la-ink); --kw-dock-active-ink: var(--la-bg);
    --kw-dock-ink-muted: var(--la-muted); --kw-dock-border: var(--la-line);
    background: var(--la-bg); color: var(--la-ink); min-width: 0; min-height: 100vh; position: relative;
    font: 400 15px/1.45 var(--la-font-body); font-variant-numeric: tabular-nums; text-align: left;
  }
  .la-root :where(h1,h2,h3,p,figure,pre,dl,dd) { margin: 0; }
  .la-root :where(button,select) { border: 1px solid var(--la-line); border-radius: 9px; color: var(--la-ink);
    background: var(--la-panel); font: inherit; padding: 6px 11px; cursor: pointer; }
  .la-root button:disabled { cursor: default; color: var(--la-muted); }
  .la-root :where(button,select,pre,[tabindex]):focus-visible { outline: 2px solid var(--la-accent); outline-offset: 2px; }
  .la-root :where(button,select):hover:not(:disabled) { border-color: var(--la-muted); }
  .la-skip { position: absolute; top: 4px; left: 4px; transform: translateY(-160%); padding: 8px;
    background: var(--la-ink); color: var(--la-bg); z-index: 5; }
  .la-skip:focus { transform: none; }
  .la-appearance, .la-layouts, .la-controls, .la-clock, .la-index-head, .la-dialog-head {
    display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0;
  }
  .la-appearance { font-size: 12px; }
  .la-appearance select { max-width: 100%; }
  .la-appearance button { text-transform: capitalize; }
  .la-layouts { gap: 2px; padding: 2px; border: 1px solid var(--la-line); border-radius: 10px; }
  .la-layouts button { border-color: transparent; background: transparent; padding: 4px 8px; color: var(--la-muted); }
  .la-layouts button[aria-pressed="true"] { background: var(--la-raised); color: var(--la-ink); }
  .la-controls { gap: 12px; padding: 12px 0; border-block: 1px solid var(--la-line); }
  .la-clock { margin-left: auto; gap: 6px; }
  .la-clock button, .la-specs, .la-index-head button { min-height: 32px; font-size: 12px; }
  .la-clock button[aria-pressed="true"] { border-color: var(--la-accent); }
  .la-led { display: inline-block; width: 7px; height: 7px; margin-right: 7px; vertical-align: .07em; border-radius: 50%; background: var(--la-muted); }
  [aria-pressed="true"] > .la-led { background: var(--la-accent); }
  .la-filter.kw-rg-dock-segments { max-width: 100%; border-radius: 10px; font: 600 12px/1.3 var(--la-font-body); }
  .la-filter .kw-rg-dock-segment { padding: 4px 9px; min-height: 30px; border-color: transparent; background: transparent; color: var(--la-muted); }
  .la-filter .kw-rg-dock-segment[aria-selected=true] { background: var(--la-raised); color: var(--la-ink); }
  .la-filter .kw-rg-dock-segment-indicator { inset-block: auto 2px; height: 2px; z-index: 1; background: var(--la-accent); }
  .la-index { margin-top: 28px; border-top: 1px solid var(--la-line); padding: 20px 0 36px; }
  .la-index-head, .la-dialog-head { justify-content: space-between; }
  .la-index-head h2 { font-size: 18px; letter-spacing: -.035em; }
  .la-families { display: grid; gap: var(--la-gap); margin-top: 12px; }
  .la-family { text-align: left; border-radius: var(--la-radius); padding: 14px; min-width: 0; }
  .la-family strong, .la-family span { display: block; }
  .la-family strong { margin-bottom: 4px; }
  .la-family span { color: var(--la-muted); font-size: 12px; }
  .la-family[aria-pressed="true"] { border-color: var(--la-accent); }
  .la-dialog { max-width: calc(100vw - 30px); max-height: 84vh; width: 510px; overflow: auto; padding: 22px;
    border: 1px solid var(--la-line); border-radius: var(--la-radius); background: var(--la-panel); color: var(--la-ink);
    box-shadow: 0 18px 75px #0005; }
  .la-dialog::backdrop { background: #070913a6; }
  .la-dialog h2 { font-size: 25px; line-height: 1.15; letter-spacing: -.035em; }
  .la-dialog p { margin-top: 10px; color: var(--la-muted); }
  .la-dialog pre { max-height: 43vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; margin: 14px 0; padding: 14px;
    border: 1px solid var(--la-line); border-radius: 10px; background: var(--la-bg); color: var(--la-ink); font: 12px/1.6 var(--la-font-mono); }
  .la-toast:not(:empty) { position: sticky; bottom: 12px; z-index: 3; width: fit-content; max-width: 100%; margin: 0 auto;
    padding: 8px 15px; border-radius: 20px; background: var(--la-accent); color: var(--la-accent-ink); font-size: 13px; }
  .la-reel { position: relative; min-width: 0; height: 1.25em; pointer-events: none;
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .la-reel > section { position: absolute; inset: 0; }
  .la-reel > section > header { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; overflow: hidden; visibility: hidden; }
  .la-reel > section > div { position: absolute; inset: auto 0 0; visibility: hidden; }
  .la-reel .kw-egr-readout { position: absolute; bottom: 0; left: 0; visibility: visible; }
  .la-reel .kw-egr-sep { white-space: pre; }
  .la-root[data-low-gpu="true"] :where(article,dialog,figure) { box-shadow: none; filter: none; }
  .la-root[data-still="true"] *, html[data-reduced-motion="true"] .la-root * {
    animation: none; transition: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .la-root *, .la-root *::before, .la-root *::after { animation: none; transition: none; }
  }
  @media (max-width: 850px) {
    .la-clock { margin-left: 0; }
  }
  @media (max-width: 600px) {
    .la-filter.kw-rg-dock-segments { width: 100%; }
    .la-filter .kw-rg-dock-segment { padding-inline: 2px; font-size: 11px; white-space: normal; }
    .la-controls { gap: 8px; }
    .la-index { margin-top: 18px; }
  }
  .la-root { padding: 0 clamp(14px,4vw,60px) 12px; }
  .la-head, .la-stage, .la-index { max-width: 1336px; margin-inline: auto; }
  .la-mast { padding: 24px 0 16px; display: flex; justify-content: space-between; align-items: end; flex-wrap: wrap; gap: 16px; }
  .la-identity { display: flex; align-items: center; gap: 13px; }
  .la-identity svg { flex: none; color: var(--la-accent); }
  .la-identity svg rect { fill: var(--la-accent); }
  .la-identity svg path { stroke: var(--la-accent-ink); stroke-linecap: round; stroke-linejoin: round; stroke-width: 2.25; }
  .la-heading h1 { font-weight: 670; font-size: clamp(2.4rem,5vw,4.4rem); letter-spacing: -.075em; line-height: 1.02; }
  .la-heading p { margin-top: 10px; color: var(--la-muted); }
  .la-root[data-slow=true] { --la-tempo: 960ms; }
  .la-stage { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); align-items: start;
    gap: clamp(12px,1.7vw,26px); padding: 20px 0 0; }
  .la-group, .la-stack, .la-card, .la-widget { min-width: 0; }
  .la-group[hidden] { display: none; }
  .la-group-head { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; margin: 0 2px 10px; }
  .la-group-head h2 { font-size: 20px; font-weight: 650; letter-spacing: -.04em; }
  .la-group-head span, .la-card-id { font: 550 11px var(--la-font-mono); color: var(--la-muted); }
  .la-stack { display: grid; gap: var(--la-gap); }
  .la-root [data-signal="pink"] { --signal: var(--la-pink); }
  .la-root [data-signal="amber"] { --signal: var(--la-amber); }
  .la-root [data-signal="red"] { --signal: var(--la-red); }
  .la-root [data-signal="purple"] { --signal: var(--la-purple); }
  .la-root [data-signal="blue"] { --signal: var(--la-blue); }
  .la-root [data-signal="green"] { --signal: var(--la-green); }
  .la-card { border: 1px solid var(--la-line); border-radius: var(--la-radius); padding: 15px 17px;
    background: linear-gradient(155deg,color-mix(in srgb,var(--signal) 5%,var(--la-panel)),var(--la-panel) 76%);
    box-shadow: inset 0 1px 0 color-mix(in srgb,var(--la-ink) 3%,transparent);
    transition: filter var(--la-tempo) var(--la-ease), border-color var(--la-tempo) var(--la-ease), transform var(--la-tempo) var(--la-ease); }
  .la-stage[data-depth="true"] .la-card[data-focused="false"] { filter: saturate(.57) blur(.55px); transform: scale(.985); }
  .la-stage[data-depth="true"] .la-card[data-focused="true"] { border-color: var(--signal); box-shadow: 0 0 0 1px var(--signal); }
  .la-stage[data-depth="true"] .la-card:focus-within, .la-stage[data-depth="true"] .la-card:hover { filter: none; }
  .la-root[data-low-gpu=true] .la-stage .la-card { filter: none; box-shadow: none; }
  .la-card-head, .la-row, .la-song, .la-call, .la-buttons, .la-score, .la-flight, .la-stop-labels {
    display: flex; align-items: center; gap: 8px; min-width: 0;
  }
  .la-card-head, .la-row, .la-score, .la-flight, .la-stop-labels { justify-content: space-between; }
  .la-card-head { padding-bottom: 12px; }
  .la-card-head h3 { min-width: 0; font-size: 13px; letter-spacing: -.015em; }
  .la-card-head h3 button { display: flex; align-items: baseline; gap: 8px; padding: 3px 0; font-weight: 620;
    border: 0; background: transparent; text-align: left; }
  .la-card-id { font-size: 10px; color: var(--signal); }
  .la-inspect { flex: 0 0 27px; height: 27px; border-radius: 50%; padding: 0; color: var(--la-muted); background: transparent; }
  .la-widget { display: grid; align-content: space-between; gap: 11px; min-height: 96px; }
  .la-widget small { color: var(--la-muted); font-size: 12px; font-weight: 480; }
  .la-widget button { font-size: 12px; min-height: 28px; }
  .la-widget > button { justify-self: start; }
  .la-widget strong { font-weight: 620; }
  .la-widget :is(.la-main-value,.la-flight strong) { display: block; font-size: clamp(19px,2vw,28px); letter-spacing: -.05em; line-height: 1.08; }
  .la-row { flex-wrap: wrap; }
  .la-mono { font-family: var(--la-font-mono); }
  .la-right { text-align: right; }
  .la-signal { color: var(--signal); }
  .la-song, .la-call { gap: 11px; }
  .la-song > div, .la-call > div { min-width: 0; flex: 1; }
  .la-song strong, .la-call strong, .la-song small, .la-call small { display: block; }
  .la-song strong, .la-call strong { font-size: 19px; letter-spacing: -.045em; }
  .la-cover { width: 56px; max-width: 24%; height: auto; flex: none; }
  .la-wave { display: flex; align-items: center; justify-content: center; gap: 3px; height: 31px; min-width: 0; }
  .la-wave i { display: block; flex: 1; height: 100%; background: var(--signal); border-radius: 4px; }
  .la-song .la-wave, .la-call .la-wave { width: clamp(33px,4.5vw,76px); }
  .la-buttons { gap: 4px; }
  .la-buttons button { display: grid; place-content: center; min-width: 29px; padding: 3px 6px; border-radius: 50%; }
  .la-meter { border-radius: 5px; height: 4px; background: var(--la-line); overflow: hidden; }
  .la-meter i { display: block; height: 100%; border-radius: inherit; background: var(--signal); }
  .la-steps { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); position: relative; gap: 2px; }
  .la-steps::before { content: ''; position: absolute; top: 11px; left: 12.5%; right: 12.5%; height: 1px; background: var(--la-line); }
  .la-steps button { display: grid; justify-items: center; gap: 5px; padding: 0; background: transparent; border: 0; min-width: 0; z-index: 1; }
  .la-steps i { display: grid; place-content: center; height: 23px; width: 23px; border-radius: 50%; background: var(--la-raised);
    border: 1px solid var(--la-line); font: 600 11px var(--la-font-mono); }
  .la-steps span { font-size: 10px; color: var(--la-muted); }
  .la-steps [data-done=true] i { color: var(--signal); border-color: var(--signal); }
  .la-steps [aria-pressed=true] i { color: var(--la-bg); background: var(--signal); }
  .la-timer { height: 49px; width: 132px; --kw-ink: var(--la-amber); }
  .la-ring { position: relative; width: 60px; height: 60px; flex: none; color: var(--signal); }
  .la-ring svg { display: block; width: 100%; height: 100%; fill: none; stroke-width: 4; }
  .la-ring-track { stroke: var(--la-line); }
  .la-ring-value { stroke: var(--signal); stroke-linecap: round; }
  .la-ring span { position: absolute; inset: 0; display: grid; place-content: center; font: 600 12px var(--la-font-mono); }
  .la-actions { display: flex; gap: 8px; }
  .la-actions button { flex: 1; }
  .la-score button { display: grid; justify-items: center; gap: 2px; background: transparent; border: 0; padding: 0; color: var(--la-muted); }
  .la-score b { color: var(--la-red); font: 680 15px var(--la-font-mono); }
  .la-score-value { width: 116px; height: 44px; }
  .la-score-value .kw-egr-readout { left: 50%; transform: translateX(-50%); }
  .la-halo { width: 71px; height: 71px; fill: var(--la-purple); }
  .la-flight strong { flex: none; }
  .la-flight-path { flex: 1; min-width: 0; width: 45%; height: 59px; }
  .la-path-track, .la-path-ink { fill: none; stroke-width: 2; stroke-linecap: round; }
  .la-path-track { stroke: var(--la-line); }
  .la-path-ink { stroke: var(--signal); }
  .la-hist { width: 100%; height: 40px; display: flex; align-items: end; gap: 3px; }
  .la-hist i { flex: 1; background: var(--signal); border-radius: 2px 2px 0 0; }
  .la-axis small, .la-stop-labels span { font: 10px var(--la-font-mono); color: var(--la-muted); }
  .la-slider input { width: 100%; margin: 0; cursor: pointer; accent-color: var(--signal); }
  .la-stop-labels [data-current=true] { color: var(--signal); font-weight: 700; }
  .la-avatar { width: 39px; height: 39px; display: grid; place-content: center; border-radius: 50%; color: var(--signal);
    background: color-mix(in srgb,var(--signal) 13%,var(--la-panel)); font: 650 18px var(--la-font-body); }
  .la-ride-path { display: block; width: 100%; height: 34px; }
  .la-widget .la-cells { display: grid; grid-template-columns: repeat(12,minmax(0,1fr)); gap: 3px; width: 100%; padding: 4px;
    background: transparent; border: 1px solid var(--signal); border-radius: 7px; }
  .la-cells i { height: 28px; background: var(--la-line); border-radius: 2px; }
  .la-cells i[data-lit=true] { background: var(--signal); }
  .la-pills { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 5px; }
  .la-pills > div { padding: 6px 8px; border-radius: 9px; background: var(--la-raised); min-width: 0; }
  .la-pills small, .la-pills b { display: block; }
  .la-pills small { font-size: 10px; }
  .la-pills b { color: var(--signal); font: 570 12px var(--la-font-mono); }
  .la-families { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .la-stage[data-layout="focus"] { grid-template-columns: minmax(0,1.3fr) minmax(0,.88fr) minmax(0,.88fr); }
  .la-stage[data-layout="focus"] .la-group[data-lead="true"] { order: -1; }
  .la-stage[data-layout="focus"] .la-group[data-lead="true"] .la-card { padding: 19px 22px; }
  .la-stage[data-layout="compact"] { grid-template-columns: 1fr; gap: 18px; }
  .la-stage[data-layout="compact"] .la-stack, .la-stage:not([data-category="all"]) .la-stack { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .la-stage[data-layout="compact"] .la-card { padding: 10px 13px; }
  .la-stage[data-layout="compact"] .la-widget { min-height: 80px; }
  .la-stage:not([data-category="all"]) { grid-template-columns: 1fr; }
  .la-stage:not([data-category="all"])[data-layout="focus"] .la-stack { grid-template-columns: repeat(2,minmax(0,1fr)); }
  @media(max-width: 1020px) {
    .la-card { padding: 13px; }
    .la-stage[data-category="all"], .la-stage[data-category="all"][data-layout="focus"] { grid-template-columns: 1fr; }
    .la-stack, .la-stage[data-layout="compact"] .la-stack, .la-stage:not([data-category="all"]) .la-stack { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .la-stage[data-layout="focus"] .la-group[data-lead="true"] .la-card:first-child { grid-column: 1 / -1; }
    .la-stage[data-layout="compact"] .la-stack { gap: 8px; }
  }
  @media(max-width: 640px) {
    .la-mast { padding: 22px 0 14px; }
    .la-identity { gap: 8px; }
    .la-identity svg { width: 34px; }
    .la-stage .la-group .la-stack { grid-template-columns: 1fr; }
    .la-stage[data-layout="focus"] .la-group[data-lead="true"] .la-card { padding: 20px; }
    .la-families { grid-template-columns: 1fr; gap: 8px; }
  }
}
`;
