import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { AXIOM_THEME_CSS } from './axiom-theme.js';

export const AXIOM_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .ax-root, .ax-root *, .ax-root *::before, .ax-root *::after { box-sizing: border-box; }
  .ax-root :where(h1,h2,h3,p,ul,ol,figure,dl,dd,pre) { margin: 0; }
  .ax-root :where(ul,ol) { padding: 0; list-style: none; }
  .ax-root :where(button,select,input,textarea) { font: inherit; color: inherit; }
  .ax-root button, .ax-root select { cursor: pointer; }
  .ax-root [hidden] { display: none; }
}
${AXIOM_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .ax-root {
    --kw-bg: var(--ax-canvas); --kw-surface: var(--ax-panel); --kw-surface-elevated: var(--ax-raised);
    --kw-border: var(--ax-line); --kw-ink: var(--ax-ink); --kw-ink-muted: var(--ax-muted);
    --kw-accent: var(--ax-accent); --kw-accent-ink: var(--ax-accent-ink);
    --kw-font-sans: var(--ax-font-body); --kw-font-mono: var(--ax-font-mono);
    --kw-radius-md: var(--ax-radius); --kw-radius-lg: var(--ax-radius);
    --kw-dock-ink: var(--ax-ink); --kw-dock-ink-muted: var(--ax-muted); --kw-dock-border: var(--ax-line);
    --kw-dock-active-ink: var(--ax-ink); --kw-dock-active-border: var(--ax-signal);
    --kw-dock-segment-bg: var(--ax-raised); --kw-dock-hover-bg: var(--ax-panel);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background-color: var(--ax-canvas); color: var(--ax-ink); font: 450 14px/1.45 var(--ax-font-body);
  }
  .ax-topbar { display: flex; align-items: center; gap: 14px; position: relative; z-index: 2;
    padding: 9px var(--ax-gutter); min-height: 52px; background-color: var(--ax-panel); border-block-end: 1px solid var(--ax-line); }
  .ax-brand, .ax-appearance, .ax-layouts, .ax-swatches { display: flex; align-items: center; }
  .ax-brand { flex: none; gap: 8px; }
  .ax-brand strong { font-size: 22px; letter-spacing: -.06em; line-height: 1; }
  .ax-appearance { margin-inline-start: auto; gap: 8px; }
  .ax-layouts,.ax-swatches { gap: 2px; }
  .ax-tool,.ax-swatch,.ax-button,.ax-root select,.ax-dialog input {
    border: 1px solid var(--ax-line); border-radius: var(--ax-radius); background-color: var(--ax-panel); color: var(--ax-ink); }
  .ax-tool,.ax-swatch { padding: 0; display: grid; place-items: center; width: 29px; height: 29px; }
  .ax-swatch { width: 22px; border: 1px solid transparent; background: transparent; }
  .ax-swatch i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid var(--ax-muted); }
  .ax-swatch[aria-pressed="true"] { border-color: var(--ax-muted); }
  .ax-tool[aria-pressed="true"],.ax-button[aria-pressed="true"] { background-color: var(--ax-raised); border-color: var(--ax-muted); }
  .ax-button,.ax-root select { min-height: 30px; padding: 4px 11px; font-size: 12px; font-weight: 600; line-height: 1.35; }
  .ax-button { display: inline-flex; justify-content: center; align-items: center; gap: 6px; }
  .ax-root button:hover:not(:disabled) { border-color: var(--ax-signal); }
  .ax-root button:disabled { color: var(--ax-muted); cursor: default; }
  .ax-root .ax-primary { background: var(--ax-accent); color: var(--ax-accent-ink); border-color: var(--ax-accent); }
  .ax-root .ax-primary:hover:not(:disabled) { border-color: var(--ax-ink); }
  .ax-skip { position: absolute; left: 12px; top: 8px; transform: translateY(-160%); z-index: 10;
    background: var(--ax-panel); color: var(--ax-ink); padding: 6px 10px; border: 1px solid var(--ax-line); }
  .ax-skip:focus { transform: none; }
  .ax-root [data-glyph-value] > header > span:last-child { display: none; }
  .ax-dialog { max-width: min(92vw, 470px); width: 420px; padding: 20px; border-radius: var(--ax-radius);
    border: 1px solid var(--ax-line); background: var(--ax-panel); color: var(--ax-ink); box-shadow: 0 16px 64px #0005; }
  .ax-dialog::backdrop { background: #11182188; }
  .ax-dialog header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-block-end: 16px; }
  .ax-dialog h2 { font-size: 20px; line-height: 1.16; }
  .ax-dialog > :not(header) + * { margin-top: 14px; }
  .ax-dialog label { display: grid; gap: 6px; color: var(--ax-muted); font-size: 13px; }
  .ax-dialog input { width: 100%; padding: 8px; font-family: var(--ax-font-mono); }
  .ax-toast { position: sticky; z-index: 5; bottom: 16px; width: fit-content; max-width: calc(100% - 24px);
    margin: 0 var(--ax-gutter) 0 auto; pointer-events: none; }
  .ax-toast span { display: block; padding: 8px 16px; border-radius: var(--ax-radius); background: var(--ax-accent);
    color: var(--ax-accent-ink); font: 600 13px/1.4 var(--ax-font-body); }
  .ax-root { background-image: linear-gradient(to right, color-mix(in srgb,var(--ax-line) 45%,transparent) 1px,transparent 1px),
    linear-gradient(to bottom,color-mix(in srgb,var(--ax-line) 45%,transparent) 1px,transparent 1px); background-size: 56px 56px; }
  .ax-topbar { min-height: 54px; padding-block: 7px; gap: clamp(10px,1.6vw,25px); }
  .ax-brand { gap: 5px; padding-inline-end: 15px; border-right: 1px solid var(--ax-line); }
  .ax-brand strong { font: 730 22px/1 var(--ax-font-display); letter-spacing: -.065em; }
  .ax-views { width: min(500px,46vw); }
  .ax-root .kw-rg-dock-segment { font: 600 12px/1.35 var(--ax-font-body); }
  .ax-root .kw-rg-dock-segment[aria-selected="true"] { color: var(--ax-ink); }
  .ax-tool,.ax-swatch,.ax-button,.ax-root select { border-radius: 4px; }
  .ax-stage { max-width: var(--ax-maxw); padding: 0 var(--ax-gutter) 26px; margin: 0 auto; display: grid;
    grid-template-columns: minmax(0,1.15fr) minmax(0,1fr); gap: var(--ax-gap); align-items: start; }
  .ax-overview { grid-column: 1/-1; display: grid; grid-template-columns: minmax(0,1fr) minmax(90px,200px); align-items: end;
    column-gap: 20px; padding: clamp(20px,2.6vw,36px) 0 10px; }
  .ax-path,.ax-meta,.ax-foot,.ax-file { color: var(--ax-muted); font: 550 11px/1.5 var(--ax-font-mono); }
  .ax-path { display: flex; align-items: center; gap: 7px; font-size: 12px; }
  .ax-path i { display: inline-block; height: 7px; width: 7px; background-color: var(--ax-accent); }
  .ax-heading h1 { margin: 6px 0; font: 610 clamp(32px,3.65vw,57px)/1.04 var(--ax-font-display); letter-spacing: -.067em; text-wrap: balance; }
  .ax-heading p { color: var(--ax-muted); font-size: 14px; }
  .ax-raster { width: 100%; max-height: 90px; }
  .ax-panel { min-width: 0; background: var(--ax-panel); border: 1px solid var(--ax-line); border-radius: var(--ax-radius); }
  .ax-panel-head,.ax-query-tools,.ax-filters,.ax-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .ax-panel-head { padding: 13px 16px; border-bottom: 1px solid var(--ax-line); }
  .ax-panel-head h2 { display: flex; align-items: center; gap: 9px; font-size: 15px; font-weight: 640; letter-spacing: -.035em; }
  .ax-panel-head h2 > span { font: 16px var(--ax-font-mono); color: var(--ax-signal); }
  .ax-meta { text-transform: uppercase; letter-spacing: .08em; }
  .ax-query-tools { justify-content: start; padding: 10px 13px; border-bottom: 1px solid var(--ax-line); }
  .ax-modes { display: flex; gap: 4px; margin-inline-end: auto; }
  .ax-query-tools select { font: 600 12px/1.35 var(--ax-font-mono); }
  .ax-button[aria-pressed="true"] { box-shadow: inset 0 -2px var(--ax-signal); }
  .ax-editor { background-color: var(--ax-canvas); }
  .ax-editor-lines { display: grid; grid-template-columns: 36px minmax(0,1fr); align-items: stretch; }
  .ax-editor-lines textarea,.ax-line-numbers { height: 115px; font: 500 13px/22px var(--ax-font-mono); padding-block: 12px; }
  .ax-line-numbers { color: var(--ax-muted); text-align: right; padding-right: 8px; overflow: auto; scrollbar-width: none; user-select: none; }
  .ax-editor textarea { resize: none; min-width: 0; width: 100%; padding-inline: 8px; border: none; background: transparent; color: var(--ax-ink); tab-size: 2; }
  .ax-root .ax-editor textarea:focus-visible { outline-offset: -2px; }
  .ax-builder { display: flex; flex-wrap: wrap; gap: 9px; padding: 10px 12px; border-bottom: 1px solid var(--ax-line); }
  .ax-builder label { display: grid; gap: 3px; color: var(--ax-muted); font: 600 11px/1.4 var(--ax-font-mono); }
  .ax-error { padding: 6px 12px; color: var(--ax-warn); }
  .ax-foot { padding: 7px 13px; border-top: 1px solid var(--ax-line); }
  .ax-foot > div { display: flex; gap: 4px; } .ax-foot .ax-button { min-height: 25px; padding-block: 2px; font-size: 11px; }
  .ax-distribution { align-self: stretch; display: flex; flex-direction: column; }
  .ax-distribution[data-sheen="active"] .ax-panel-head { background: radial-gradient(at var(--kw-sheen-x) var(--kw-sheen-y),var(--ax-tint),transparent 80%); }
  .ax-chart-body { flex: 1; display: grid; gap: 13px; align-items: center; grid-template-columns: minmax(0,1.65fr) minmax(125px,1fr); padding: 12px 15px; }
  .ax-buckets { min-width: 0; }
  .ax-bars { height: 98px; display: grid; grid-template-columns: repeat(16,minmax(0,1fr)); gap: clamp(2px,.3vw,5px); align-items: end;
    background: repeating-linear-gradient(to top,var(--ax-line) 0 1px,transparent 1px 24px); }
  .ax-bars i { display: block; background-color: var(--ax-accent); border-top: 2px solid var(--ax-signal); transition: height 180ms var(--ax-ease); }
  .ax-bars i:nth-child(4n) { background: var(--ax-tint); border-color: var(--ax-muted); }
  .ax-buckets figcaption { display: flex; justify-content: space-between; margin-top: 6px; color: var(--ax-muted); font: 11px var(--ax-font-mono); }
  .ax-chart-body [data-glyph-value] { --kw-surface: var(--ax-panel); --kw-border: transparent; }
  .ax-events { grid-column: 1/-1; }
  .ax-filters { padding: 9px 13px; }
  .ax-filter-list { display: flex; flex-wrap: wrap; gap: 4px; }
  .ax-filter-list .ax-button { min-height: 27px; font: 550 11px/1.3 var(--ax-font-mono); }
  .ax-table-wrap { max-width: 100%; overflow-x: auto; }
  .ax-events table { width: 100%; border-collapse: collapse; text-align: left; white-space: nowrap; font: 500 12px/1.4 var(--ax-font-mono); }
  .ax-events th,.ax-events td { padding: 8px 13px; border-top: 1px solid var(--ax-line); }
  .ax-events th { background: var(--ax-raised); color: var(--ax-muted); font-size: 11px; }
  .ax-events td:first-child,.ax-events td:last-child { color: var(--ax-muted); }
  .ax-http { display: inline-block; min-width: 35px; text-align: center; padding-inline: 3px; color: var(--ax-good); border-inline-start: 2px solid currentColor; }
  .ax-http[data-error="true"] { color: var(--ax-warn); }
  .ax-service-grid { grid-column: 1/-1; display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 8px; margin-top: 15px; }
  .ax-service { display: grid; gap: 4px; text-align: left; padding: 10px; background: var(--ax-panel); border: 1px solid var(--ax-line); border-radius: var(--ax-radius); }
  .ax-service span { color: var(--ax-muted); font: 11px/1.45 var(--ax-font-mono); }
  .ax-stage[data-layout="stream"] { grid-template-columns: minmax(0,1.4fr) minmax(0,.85fr); }
  .ax-stage[data-layout="stream"] .ax-events { grid-column: 1; grid-row: 2/4; }
  .ax-stage[data-layout="stream"] .ax-hud,.ax-stage[data-layout="stream"] .ax-distribution { grid-column: 2; }
  .ax-stage[data-layout="compact"] { grid-template-columns: minmax(0,.86fr) minmax(0,1.3fr); }
  .ax-stage[data-layout="compact"] .ax-distribution { grid-column: 1; grid-row: 2; }
  .ax-stage[data-layout="compact"] .ax-hud { grid-column: 2; grid-row: 2; }
  .ax-stage:not([data-view="query"]):not([data-layout="stream"]) .ax-distribution { grid-column: 1/-1; }
  @media (max-width: 990px) {
    .ax-topbar { gap: 8px; flex-wrap: wrap; }
    .ax-brand { padding-inline-end: 7px; }
    .ax-chart-body { grid-template-columns: minmax(0,1fr) minmax(105px,.7fr); padding: 8px; gap: 3px; }
    .ax-appearance { gap: 3px; } .ax-tool { width: 24px; } .ax-swatch { width: 16px; }
    .ax-root .ax-views { width: min(320px,45vw); } .ax-root .kw-rg-dock-segment { padding-inline: 3px; font-size: 11px; }
    .ax-stage[data-layout="stream"] .ax-chart-body { grid-template-columns: 1fr; }
    .ax-service-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @media (max-width: 740px) {
    .ax-topbar { display: grid; grid-template-columns: minmax(0,1fr) auto auto; padding-inline: 10px; }
    .ax-token-prefix { display: none; } .ax-brand { width: fit-content; }
    .ax-root .ax-views { order: 3; grid-column: 1/-1; width: 100%; }
    .ax-stage,.ax-stage[data-layout="stream"],.ax-stage[data-layout="compact"] { grid-template-columns: minmax(0,1fr); }
    .ax-stage[data-layout] .ax-overview,.ax-stage[data-layout] .ax-hud,.ax-stage[data-layout] .ax-distribution,.ax-stage[data-layout] .ax-events { grid-column: 1; grid-row: auto; }
    .ax-stage[data-layout="stream"] .ax-events { order: -1; } .ax-stage[data-layout="stream"] .ax-overview { order: -2; }
    .ax-stage[data-layout="compact"] .ax-distribution { order: -1; } .ax-stage[data-layout="compact"] .ax-overview { order: -2; }
    .ax-stage[data-layout="stream"] .ax-chart-body,.ax-chart-body { grid-template-columns: minmax(0,1.35fr) minmax(118px,.85fr); }
    .ax-overview { grid-template-columns: 1fr; padding-top: 20px; } .ax-raster { display: none; }
    .ax-heading h1 { max-width: 17ch; } .ax-meta { font-size: 10px; }
    .ax-filters { align-items: start; } .ax-query-tools { padding-inline: 8px; gap: 4px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .ax-root [data-kaiwu-active="true"] { outline: 2px solid var(--ax-signal); outline-offset: -2px; }
  .ax-root :where(button,a,input,select,textarea,summary,[tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .ax-root [hidden] { display: none; }
  .ax-root[data-reduced-motion="true"] *, .ax-root[data-reduced-motion="true"] *::before, .ax-root[data-reduced-motion="true"] *::after { animation: none; transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .ax-root *, .ax-root *::before, .ax-root *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
