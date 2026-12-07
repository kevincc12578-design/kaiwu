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
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh; padding-block: 14px 0;
    font: 400 13.5px/1.4 var(--nd-font-body); -webkit-font-smoothing: antialiased; text-align: left;
    color: var(--nd-ink); background-color: var(--nd-bg); overflow-wrap: anywhere;
    background-image: radial-gradient(var(--nd-grid) 1px, transparent 1px); background-size: 14px 14px; }
  .nd-workspace :where(h1,h2,h3,p,figure,ul,dl,dd) { margin: 0; }
  .nd-workspace button, .nd-workspace input { color: inherit; font: inherit; }
  .nd-workspace button { background: transparent; border: 0; padding: 0; cursor: pointer; touch-action: manipulation; }
  .nd-workspace :where(button, input, [tabindex]):focus-visible { outline: 2px solid var(--nd-signal); outline-offset: 2px; }
  .nd-workspace :where(h1,h2,h3) { color: var(--nd-ink); }
  .nd-workspace :where(kbd,code) { font-family: var(--nd-font-mono); }
  .nd-workspace .nd-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    background: var(--nd-accent); color: var(--nd-accent-ink); padding: 6px 13px; border-radius: 999px; font: 700 12px var(--nd-font-mono); letter-spacing: .08em; white-space: nowrap; text-transform: uppercase; }
  .nd-skip { position: absolute; inset: 4px auto auto 12px; z-index: 5; transform: translateY(-150%); padding: 8px 12px;
    color: var(--nd-ink); background: var(--nd-panel); }
  .nd-skip:focus { transform: none; }
  .nd-topbar, .nd-stage { width: min(calc(100% - 2 * var(--nd-gutter)), var(--nd-measure)); margin-inline: auto; min-width: 0; }
  .nd-topbar { background: var(--nd-panel); border: 1px solid var(--nd-line); border-radius: var(--nd-radius); }
  .nd-rail { min-height: 63px; padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; gap: var(--nd-gap); }
  .nd-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .nd-brand h1 { font: 700 18px/1.1 var(--nd-font-mono); letter-spacing: .12em; }
  .nd-brand p { color: var(--nd-muted); font: 400 12px/1.4 var(--nd-font-mono); letter-spacing: .06em; }
  .nd-brand-dot { width: 12px; height: 12px; flex: none; border-radius: 50%; background: var(--nd-accent); }
  .nd-rail .kw-rg-dock-segments { --kw-dock-segment-padding: 4px; border: 1px solid var(--nd-line); border-radius: 999px; background: var(--nd-bg); }
  .nd-rail .kw-rg-dock-segment { padding: 6px 16px; min-height: 29px; border-radius: 999px;
    color: var(--nd-muted); font: 400 12px var(--nd-font-mono); letter-spacing: .08em; }
  .nd-rail .kw-rg-dock-segment-indicator { background: var(--nd-ink); border-radius: 999px; }
  .nd-rail .kw-rg-dock-segment[aria-selected=true] { background: var(--nd-ink); color: var(--nd-bg); font-weight: 700; }
  .nd-stage { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-areas: "matrix" "bus" "footer";
    gap: var(--nd-gap); padding-top: var(--nd-gap); }
  .nd-stage > *, .nd-card, .nd-column { min-width: 0; }
  .nd-stage[data-layout=telemetry] { grid-template-columns: minmax(218px, .67fr) minmax(0, 2.22fr); grid-template-areas: "bus matrix" "footer footer"; }
  .nd-stage[data-layout=compact] { max-width: 1080px; gap: 8px; grid-template-areas: "bus" "matrix" "footer"; }
  .nd-matrix { grid-area: matrix; display: grid; gap: var(--nd-gap);
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.18fr) minmax(0, .96fr); }
  .nd-stage[data-layout=matrix] .nd-matrix { min-height: calc(100dvh - 279px); }
  .nd-column { display: flex; flex-direction: column; gap: var(--nd-gap); }
  .nd-card { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border: 1px solid var(--nd-line);
    border-radius: var(--nd-radius); background: var(--nd-panel); }
  .nd-card:last-child { flex: 1; }
  .nd-card-head, .nd-foot, .nd-bus-head, .nd-widget-meta, .nd-diag-actions, .nd-dialog-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .nd-card-head, .nd-bus h2 { color: var(--nd-muted); font: 400 12px/1.4 var(--nd-font-mono); letter-spacing: .08em; }
  .nd-card-head h2 { color: inherit; font: inherit; text-transform: uppercase; }
  .nd-card-head b, .nd-card-head strong { font-size: 11px; text-align: end; }
  .nd-card-head strong { color: var(--nd-ink); }
  .nd-card-head .nd-badge { padding: 2px 8px; border-radius: 999px; background: var(--nd-accent); color: var(--nd-accent-ink); }
  .nd-plot svg { display: block; width: 100%; }
  .nd-plot .nd-clock, .nd-plot .nd-wave, .nd-plot .nd-spectrum { height: auto; }
  .nd-wave polyline { stroke: var(--nd-trace); }
  .nd-heat { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .nd-heat span { display: grid; place-items: center; min-height: 26px; border: 1px solid var(--nd-line);
    border-radius: 6px; font: 700 10px var(--nd-font-mono); background: var(--nd-bg); color: var(--nd-muted); }
  .nd-heat [data-level="1"] { background: var(--nd-raised); color: var(--nd-ink); }
  .nd-heat [data-level="2"] { background: color-mix(in srgb, var(--nd-raised), var(--nd-ink) 12%); color: var(--nd-ink); }
  .nd-heat [data-level="3"] { background: var(--nd-ink); color: var(--nd-bg); }
  .nd-heat [data-level="4"] { background: var(--nd-accent); color: var(--nd-accent-ink); border-color: var(--nd-accent); }
  .nd-glyph-body { display: grid; grid-template-columns: minmax(0, 120px) minmax(0, 1fr); align-items: center; gap: 12px; }
  .nd-ring { width: 120px; max-width: 100%; }
  .nd-zone-controls { display: grid; gap: 6px; }
  .nd-zone-controls button { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 7px 10px;
    font: 400 11px var(--nd-font-mono); text-align: start; border: 1px solid var(--nd-line); border-radius: 10px;
    color: var(--nd-muted); background: var(--nd-bg); }
  .nd-zone-controls button[aria-pressed=true] { border-color: var(--nd-ink); color: var(--nd-ink); }
  .nd-zone-controls button[aria-pressed=true] strong { color: var(--nd-signal); }
  .nd-card[data-pulse=true] .nd-ring { animation: nd-pulse 650ms var(--nd-ease); }
  @keyframes nd-pulse { 30% { transform: scale(1.07); filter: drop-shadow(0 0 6px var(--nd-accent)); } }
  .nd-foot { margin-top: auto; border-top: 1px dashed var(--nd-line); padding-top: 8px; font: 400 11px var(--nd-font-mono); }
  .nd-foot span { color: var(--nd-muted); }
  .nd-workspace .nd-button, .nd-foot button, .nd-workspace .nd-export, .nd-dialog-head button, .nd-diag-actions button {
    border: 1px solid var(--nd-line); border-radius: 999px; padding: 6px 12px; background: var(--nd-bg);
    font: 400 11px var(--nd-font-mono); letter-spacing: .08em; }
  .nd-workspace :is(.nd-button,.nd-foot button,.nd-export,.nd-dialog-head button,.nd-diag-actions button):hover { border-color: var(--nd-ink); }
  .nd-steps-body { display: flex; align-items: center; gap: 14px; }
  .nd-step-gauge { width: 112px; height: 112px; flex: none; }
  .nd-steps-body > div > span { color: var(--nd-muted); font: 400 11px var(--nd-font-mono); }
  .nd-reel { width: 102px; height: 31px; position: relative; --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .nd-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .nd-reel > section > header { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; overflow: hidden; visibility: hidden; }
  .nd-reel > section > div { visibility: hidden; }
  .nd-reel .kw-egr-readout { position: absolute; top: 50%; left: 0; transform: translateY(-50%); visibility: visible; }

  .nd-bus { grid-area: bus; align-self: start; padding: 13px 16px; border: 1px solid var(--nd-line);
    border-radius: var(--nd-radius); background: var(--nd-panel); }
  .nd-bus-head, .nd-bus-tools { flex-wrap: wrap; }
  .nd-bus-tools, .nd-filters { display: flex; align-items: center; gap: 6px; }
  .nd-filters { flex-wrap: wrap; }
  .nd-filters button { padding: 4px 12px; border: 1px solid var(--nd-line); border-radius: 999px; color: var(--nd-muted);
    font: 400 12px var(--nd-font-mono); }
  .nd-filters button[aria-pressed=true] { background: var(--nd-accent); color: var(--nd-accent-ink); border-color: var(--nd-accent); font-weight: 700; }
  .nd-widgets { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--nd-gap); margin-top: 12px; }
  .nd-widgets button { display: grid; gap: 6px; padding: 11px 13px; border: 1px solid var(--nd-line); border-radius: 12px;
    text-align: left; background: var(--nd-bg); transition: border-color var(--nd-tempo) var(--nd-ease); }
  .nd-widgets button:hover, .nd-widgets button[aria-pressed=true] { border-color: var(--nd-ink); }
  .nd-widget-meta, .nd-widget-readout { font: 400 11px/1.5 var(--nd-font-mono); color: var(--nd-muted); }
  .nd-widget-meta b { color: var(--nd-signal); }
  .nd-widgets button > strong { font: 700 13.5px/1.5 var(--nd-font-mono); }
  .nd-stage[data-layout=telemetry] .nd-widgets { grid-template-columns: minmax(0,1fr); }

  .nd-footer { grid-area: footer; padding: 12px 0 16px; border-top: 1px solid var(--nd-line); }
  .nd-appearance, .nd-swatches, .nd-layouts { display: flex; flex-wrap: wrap; align-items: center; }
  .nd-appearance { gap: 8px; justify-content: end; }
  .nd-swatches { gap: 2px; }
  .nd-swatches button { width: 24px; height: 28px; display: grid; place-items: center; border-radius: 999px; }
  .nd-swatches button[aria-pressed=true] { outline: 1px solid var(--nd-muted); outline-offset: -2px; }
  .nd-swatches i { width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 0 1px var(--nd-line); }
  .nd-appearance .nd-theme { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--nd-line); border-radius: 999px; }
  .nd-theme svg { width: 16px; height: 16px; }
  .nd-layouts { border: 1px solid var(--nd-line); border-radius: 999px; padding: 2px; background: var(--nd-panel); }
  .nd-layouts button { padding: 5px 8px; border-radius: 999px; font-size: 12px; line-height: 1.3; color: var(--nd-muted); }
  .nd-layouts button[aria-pressed=true] { background: var(--nd-raised); color: var(--nd-ink); }

  .nd-dialog { width: min(440px, calc(100% - 36px)); max-height: calc(100dvh - 40px); padding: 24px; margin: auto;
    border: 1px solid var(--nd-line); border-radius: var(--nd-radius); color: var(--nd-ink); background: var(--nd-panel);
    box-shadow: 0 12px 36px var(--nd-shadow); }
  .nd-dialog::backdrop { background: rgb(5 5 8 / .67); }
  .nd-dialog-head h2 { font-size: 22px; }
  .nd-diag-state { display: flex; align-items: center; gap: 22px; padding: 15px 0 20px; }
  .nd-diag-state strong { font: 700 30px var(--nd-font-mono); }
  .nd-diag-state p { margin-top: 5px; color: var(--nd-muted); font-size: 12px; }
  .nd-diag-actions { justify-content: start; }
  .nd-diag-actions button { min-height: 36px; font-size: 12px; }
  .nd-toast { position: fixed; inset: auto 16px 16px auto; max-width: calc(100% - 32px); color: var(--nd-signal);
    font: 550 12px var(--nd-font-mono); }
  .nd-toast:not(:empty) { padding: 10px 12px; border: 1px solid var(--nd-line); border-radius: 999px; background: var(--nd-panel); }

  @media (max-width: 1120px) {
    .nd-matrix { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .nd-widgets { grid-template-columns: repeat(2, minmax(0,1fr)); }
    .nd-stage[data-layout=telemetry] { grid-template-columns: minmax(0, 1fr); grid-template-areas: "bus" "matrix" "footer"; }
    .nd-stage[data-layout=telemetry] .nd-widgets { grid-template-columns: repeat(2, minmax(0,1fr)); }
  }
  @media (max-width: 740px) {
    .nd-workspace { padding-top: 10px; }
    .nd-matrix { grid-template-columns: minmax(0, 1fr); }
    .nd-rail { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; padding-inline: 12px; }
    .nd-rail > :last-child { grid-column: 2; grid-row: 1; }
    .nd-rail .kw-rg-dock-segments { grid-column: 1 / -1; width: 100%; }
    .nd-rail .kw-rg-dock-segment { padding-inline: 5px; }
    .nd-brand h1 { font-size: 14px; }
    .nd-brand p { font-size: 10px; }
    .nd-widget-meta { flex-wrap: wrap; }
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
