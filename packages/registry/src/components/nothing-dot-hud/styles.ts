import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { NOTHING_THEME_CSS } from './nothing-theme.js';

export const NOTHING_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.nd-workspace) { margin: 0; } }
${NOTHING_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .nd-workspace, .nd-workspace *, .nd-workspace *::before, .nd-workspace *::after { box-sizing: border-box; }
  .nd-workspace { --kw-bg: var(--nd-bg); --kw-surface: var(--nd-panel); --kw-surface-elevated: var(--nd-raised);
    --kw-ink: var(--nd-ink); --kw-ink-muted: var(--nd-muted); --kw-border: var(--nd-line);
    --kw-accent: var(--nd-accent); --kw-accent-ink: var(--nd-accent-ink);
    --kw-font-sans: var(--nd-font-body); --kw-font-mono: var(--nd-font-mono);
    --kw-dock-active-ink: var(--nd-ink); --kw-dock-ink-muted: var(--nd-muted); --kw-dock-dur: var(--nd-tempo);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh; padding-bottom: 36px;
    font: 400 14px/1.45 var(--nd-font-body); -webkit-font-smoothing: antialiased; text-align: left;
    color: var(--nd-ink); background-color: var(--nd-bg); overflow-wrap: anywhere; }
  .nd-workspace :where(h1,h2,h3,p,figure,ul,dl,dd) { margin: 0; }
  .nd-workspace button, .nd-workspace input { color: inherit; font: inherit; }
  .nd-workspace button { background: transparent; border: 0; padding: 0; cursor: pointer; touch-action: manipulation; }
  .nd-workspace :where(button, input, [tabindex]):focus-visible { outline: 2px solid var(--nd-signal); outline-offset: 2px; }
  .nd-workspace :where(h1,h2,h3) { color: var(--nd-ink); }
  .nd-workspace h1 { font-size: clamp(38px, 5.2vw, 74px); line-height: 1.04; letter-spacing: -.065em; font-weight: 680; }
  .nd-workspace h2 { font-size: clamp(19px, 2vw, 27px); letter-spacing: -.055em; line-height: 1.16; font-weight: 630; }
  .nd-workspace h3 { font-size: 16px; letter-spacing: -.035em; }
  .nd-workspace :where(kbd,code) { font-family: var(--nd-font-mono); }
  .nd-workspace .nd-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    background: var(--nd-accent); color: var(--nd-accent-ink); padding: 8px 13px; border-radius: 6px; font-weight: 700; white-space: nowrap; }
  .nd-skip { position: absolute; inset: 4px auto auto 12px; z-index: 5; transform: translateY(-150%); padding: 8px 12px;
    color: var(--nd-ink); background: var(--nd-panel); }
  .nd-skip:focus { transform: none; }
  .nd-topbar { border-bottom: 1px solid var(--nd-line); background: var(--nd-bg); }
  .nd-rail, .nd-stage { width: min(calc(100% - 2 * var(--nd-gutter)), var(--nd-measure)); margin-inline: auto; min-width: 0; }
  .nd-rail { min-height: 60px; display: flex; align-items: center; gap: clamp(12px, 3.4vw, 50px); }
  .nd-brand { display: flex; align-items: center; gap: 9px; font-size: 21px; font-weight: 700; letter-spacing: -.05em; }
  .nd-brand svg { width: 26px; height: 26px; color: var(--nd-signal); }
  .nd-rail > :last-child { margin-inline-start: auto; }
  .nd-rail .kw-rg-dock-segments { align-self: stretch; align-items: stretch; border: 0; font: 600 13px/1.2 var(--nd-font-body); }
  .nd-rail .kw-rg-dock-segment { padding: 4px 12px; }
  .nd-stage { display: grid; gap: var(--nd-gap); padding-block: 30px 12px; }
  .nd-stage > *, .nd-workspace article { min-width: 0; }
  .nd-intro { grid-area: intro; display: flex; align-items: end; justify-content: space-between; gap: var(--nd-gap); padding-block: 6px 12px; }
  .nd-kicker, .nd-eyebrow { font: 650 10.5px/1.35 var(--nd-font-mono); letter-spacing: .11em; color: var(--nd-muted); }
  .nd-kicker { margin-bottom: 8px; color: var(--nd-signal); }
  .nd-eyebrow { margin-bottom: 4px; }
  .nd-appearance { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .nd-swatches, .nd-layouts, .nd-filters { display: flex; align-items: center; flex-wrap: wrap; }
  .nd-swatches { gap: 2px; }
  .nd-swatches button { display: grid; place-items: center; width: 24px; height: 28px; border-radius: 7px; }
  .nd-swatches button[aria-pressed=true] { outline: 1px solid var(--nd-muted); outline-offset: -2px; }
  .nd-swatches i { display: block; width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 0 1px var(--nd-line); }
  .nd-appearance .nd-theme { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--nd-line); border-radius: 6px; }
  .nd-theme svg, .nd-button svg { width: 16px; height: 16px; }
  .nd-layouts, .nd-filters { border: 1px solid var(--nd-line); border-radius: 7px; padding: 2px; background: var(--nd-panel); }
  .nd-layouts button, .nd-filters button { padding: 5px 8px; border-radius: 4px; font-size: 12px; line-height: 1.3; color: var(--nd-muted); }
  .nd-layouts button[aria-pressed=true], .nd-filters button[aria-pressed=true] { background: var(--nd-raised); color: var(--nd-ink); }
  .nd-workspace .nd-button, .nd-dialog-head button { display: inline-flex; justify-content: center; align-items: center;
    gap: 6px; border: 1px solid var(--nd-line); border-radius: 6px; padding: 6px 10px; font-size: 12px; font-weight: 600; }
  .nd-workspace .nd-button:hover, .nd-dialog-head button:hover, .nd-appearance .nd-theme:hover { background: var(--nd-raised); }
  .nd-panel-head, .nd-dialog-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .nd-dialog { width: min(440px, calc(100% - 36px)); max-height: calc(100dvh - 40px); padding: 24px; margin: auto;
    border: 1px solid var(--nd-line); border-radius: var(--nd-radius); color: var(--nd-ink); background-color: var(--nd-panel); }
  .nd-dialog::backdrop { background: rgb(5 5 8 / .67); }
  .nd-dialog-head { margin-bottom: 20px; }
  .nd-dialog-head h2 { font-size: 22px; }
  .nd-toast { max-width: min(100% - 32px, var(--nd-measure)); margin-inline: auto; color: var(--nd-signal); font: 550 12px var(--nd-font-mono); }
  .nd-toast:not(:empty) { padding: 10px 12px; border-inline-start: 2px solid var(--nd-accent); background: var(--nd-panel); }
  .nd-reel { position: relative; flex: none; --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .nd-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .nd-reel > section > header { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; overflow: hidden; visibility: hidden; }
  .nd-reel > section > div { visibility: hidden; }
  .nd-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); visibility: visible; }

  .nd-workspace { background-image: radial-gradient(circle at 1px 1px, var(--nd-grid) .85px, transparent .95px); background-size: 14px 14px; }
  .nd-brand { font: 750 20px/1 var(--nd-font-mono); letter-spacing: -.09em; }
  .nd-brand svg { color: var(--nd-ink); }
  .nd-workspace .nd-primary { border-radius: 3px; }
  .nd-rail .kw-rg-dock-segment { font: 700 12px var(--nd-font-mono); letter-spacing: .06em; }
  .nd-stage { grid-template-columns: minmax(0, 1fr); grid-template-areas: "intro" "matrix" "bus"; }
  .nd-stage[data-layout=telemetry] { grid-template-columns: minmax(218px, .67fr) minmax(0, 2.22fr); grid-template-areas: "intro intro" "bus matrix"; }
  .nd-stage[data-layout=compact] { max-width: 1080px; gap: 8px; grid-template-areas: "intro" "bus" "matrix"; }
  .nd-workspace h1 { font: 700 clamp(37px, 5.5vw, 72px)/1.02 var(--nd-font-mono); letter-spacing: -.1em; }
  .nd-intro { padding-bottom: 10px; }
  .nd-kicker::before { content: ''; display: inline-block; vertical-align: .05em; width: 6px; height: 6px; margin-right: 8px; background: var(--nd-accent); }
  .nd-topbar, .nd-card, .nd-bus { box-shadow: 0 4px 14px -12px var(--nd-shadow); }
  .nd-layouts, .nd-filters, .nd-layouts button, .nd-filters button, .nd-appearance .nd-theme { border-radius: 3px; }
  .nd-matrix { grid-area: matrix; display: grid; gap: var(--nd-gap); grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .nd-card { display: grid; grid-template-rows: auto minmax(110px, 1fr) auto; gap: 10px; padding: 17px 18px 12px;
    border: 1px solid var(--nd-line); border-radius: var(--nd-radius); background: var(--nd-panel); }
  .nd-card-head, .nd-foot, .nd-bus-head, .nd-widget-meta, .nd-diag-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .nd-card-head h2 { text-transform: uppercase; font: 700 clamp(14px, 1.3vw, 19px)/1.2 var(--nd-font-body); letter-spacing: -.04em; }
  .nd-card-head b { color: var(--nd-muted); font: 550 10px var(--nd-font-mono); letter-spacing: .1em; }
  .nd-plot, .nd-glyph-body, .nd-steps-body { display: flex; align-items: center; justify-content: center; min-width: 0; }
  .nd-plot svg { display: block; height: 89px; max-width: 100%; }
  .nd-plot .nd-clock { width: min(92%, 240px); }
  .nd-plot .nd-wave, .nd-plot .nd-spectrum { width: 94%; }
  .nd-wave polyline { stroke: var(--nd-trace); }
  .nd-plot .nd-heat { width: 213px; }
  .nd-glyph-body, .nd-steps-body { gap: clamp(10px, 2.8vw, 34px); }
  .nd-ring { width: 106px; height: 106px; max-width: 46%; }
  .nd-zone-controls { display: grid; grid-template-columns: repeat(2, auto); gap: 6px; }
  .nd-zone-controls button { padding: 5px 7px; font: 600 11px var(--nd-font-mono); border: 1px solid var(--nd-line); border-radius: 3px; }
  .nd-zone-controls i { display: inline-block; width: 5px; height: 5px; border-radius: 100%; background: var(--nd-line); }
  .nd-zone-controls button[aria-pressed=true] { background: var(--nd-raised); }
  .nd-zone-controls button[aria-pressed=true] i { background: var(--nd-signal); }
  .nd-card[data-pulse=true] .nd-ring { animation: nd-pulse 650ms var(--nd-ease); }
  @keyframes nd-pulse { 30% { transform: scale(1.07); filter: drop-shadow(0 0 6px var(--nd-accent)); } }
  .nd-foot { min-height: 32px; border-top: 1px dotted var(--nd-line); padding-top: 8px; font: 550 11px var(--nd-font-mono); }
  .nd-foot span, .nd-steps-body span:not(.kw-egr-readout):not([class]) { color: var(--nd-muted); }
  .nd-foot button, .nd-bus-tools .nd-export, .nd-diag-actions button { border: 1px solid var(--nd-line); border-radius: 3px; padding: 4px 9px; }
  .nd-foot button, .nd-bus-tools .nd-export { font: 650 11px var(--nd-font-mono); color: var(--nd-ink); background-color: var(--nd-raised); }
  .nd-step-gauge { width: 104px; height: 104px; flex: none; position: relative; display: grid; place-items: center; }
  .nd-step-gauge > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .nd-step-gauge .kw-rg-dock-orbit-value { font: 700 16px var(--nd-font-mono); }
  .nd-steps-body > div > span { font: 550 10px var(--nd-font-mono); letter-spacing: .09em; }
  .nd-reel { width: 106px; height: 41px; }
  .nd-bus { grid-area: bus; align-self: start; min-width: 0; padding: 17px 18px; border: 1px solid var(--nd-line);
    border-radius: var(--nd-radius); background: var(--nd-panel); }
  .nd-bus h2, .nd-dialog h2 { text-transform: uppercase; font-family: var(--nd-font-mono); }
  .nd-bus-head, .nd-bus-tools { flex-wrap: wrap; }
  .nd-bus-tools { display: flex; align-items: center; gap: 10px; }
  .nd-widgets { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; margin-top: 15px; }
  .nd-widgets button { display: grid; gap: 5px; padding: 12px; border: 1px solid var(--nd-line); border-radius: 3px;
    text-align: left; background: var(--nd-bg); transition: transform var(--nd-tempo) var(--nd-ease); }
  .nd-widgets button:hover { background: var(--nd-raised); }
  .nd-widgets button:active { transform: translateY(1px); }
  .nd-widget-meta { font: 550 9.5px var(--nd-font-mono); color: var(--nd-muted); letter-spacing: .06em; }
  .nd-widget-meta b { font-weight: 650; }
  .nd-widgets button[aria-pressed=true] .nd-widget-meta b { color: var(--nd-signal); }
  .nd-widgets button[aria-pressed=true] .nd-widget-meta b::before { content: ''; width: 5px; height: 5px; display: inline-block;
    vertical-align: 1px; background: var(--nd-accent); border-radius: 50%; margin-right: 4px; }
  .nd-widgets button > strong { font: 700 17px var(--nd-font-mono); letter-spacing: -.045em; }
  .nd-widget-readout { color: var(--nd-muted); font-size: 11px; }
  .nd-stage[data-layout=telemetry] .nd-matrix { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .nd-stage[data-layout=telemetry] .nd-widgets { grid-template-columns: minmax(0,1fr); }
  .nd-diag-state { display: flex; align-items: center; gap: 22px; padding: 15px 0 20px; }
  .nd-diag-state strong { font: 700 30px var(--nd-font-mono); }
  .nd-diag-state p { margin-top: 5px; color: var(--nd-muted); font-size: 12px; }
  .nd-diag-actions { justify-content: start; }
  .nd-diag-actions button { min-height: 36px; font-size: 12px; }
  @media (max-width: 930px) {
    .nd-intro { flex-wrap: wrap; }
    .nd-matrix { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .nd-widgets { grid-template-columns: repeat(2, minmax(0,1fr)); }
    .nd-stage[data-layout=telemetry] { grid-template-columns: minmax(0,1fr); grid-template-areas: "intro" "bus" "matrix"; }
    .nd-stage[data-layout=telemetry] .nd-widgets { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .nd-stage[data-layout=compact] .nd-card { padding: 10px; }
  }
  @media (max-width: 580px) {
    .nd-matrix, .nd-stage[data-layout=telemetry] .nd-matrix { grid-template-columns: minmax(0,1fr); }
    .nd-card { padding: 14px 15px 10px; }
    .nd-widgets, .nd-stage[data-layout=telemetry] .nd-widgets { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .nd-widget-meta { flex-wrap: wrap; }
    .nd-bus-tools .nd-filters button { font-size: 11px; padding-inline: 6px; }
  }

  @media (max-width: 650px) {
    .nd-stage { width: calc(100% - 28px); padding-top: 22px; }
    .nd-rail { width: calc(100% - 28px); display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 8px; padding-top: 8px; }
    .nd-rail > :last-child { grid-column: 2; grid-row: 1; }
    .nd-rail .kw-rg-dock-segments { grid-column: 1 / -1; grid-row: 2; width: 100%; margin-top: 5px; }
    .nd-rail .kw-rg-dock-segment { min-height: 34px; }
    .nd-intro { align-items: start; flex-direction: column; }
    .nd-appearance { gap: 6px; }
    .nd-layouts button, .nd-filters button { padding-inline: 7px; }
  }

}
@layer patch-eu {}
@layer locked-eu-guard {
  .nd-workspace [data-kaiwu-active="true"] { outline: 2px solid var(--nd-signal); outline-offset: -2px; }
  .nd-workspace[data-reduced-motion="true"] *, .nd-workspace[data-reduced-motion="true"] *::after {
    transition-duration: 0s; animation-duration: 0s; }
  .nd-workspace[data-low-gpu="true"] :is(article, dialog, .nd-panel) { box-shadow: none; }
  @media (prefers-reduced-motion: reduce) {
    .nd-workspace *, .nd-workspace *::after { transition-duration: 0s; animation-duration: 0s; scroll-behavior: auto; }
  }
}
`;
