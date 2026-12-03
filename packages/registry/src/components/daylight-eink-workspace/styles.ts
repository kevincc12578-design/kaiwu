import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { DAYLIGHT_THEME_CSS } from './daylight-theme.js';

export const DAYLIGHT_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .dl-workspace, .dl-workspace *, .dl-workspace *::before, .dl-workspace *::after { box-sizing: border-box; }
  .dl-workspace :where(h1, h2, h3, p, ul, ol, figure, blockquote) { margin: 0; }
  .dl-workspace :where(ul, ol) { list-style: none; padding: 0; }
  .dl-workspace :where(button, select, input, textarea) { color: inherit; font: inherit; }
  .dl-workspace :where(button, select, summary, input[type=range]) { cursor: pointer; }
}

${DAYLIGHT_THEME_CSS}

@property --dl-backlight-level {
  syntax: '<percentage>';
  inherits: false;
  initial-value: 32%;
}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}


  .dl-workspace {
    --kw-bg: var(--dl-inset);
    --kw-surface: var(--dl-surface);
    --kw-border: var(--dl-line);
    --kw-ink: var(--dl-ink);
    --kw-ink-muted: var(--dl-muted);
    --kw-accent: var(--dl-accent);
    --kw-accent-ink: var(--dl-on-primary);
    --kw-font-sans: var(--dl-font-sans);
    --kw-font-mono: var(--dl-font-mono);
    --kw-dock-dur: var(--dl-duration);
    --kw-dock-backplate-bg: transparent;
    --kw-dock-active-bg: var(--dl-primary);
    --kw-dock-active-border: var(--dl-primary);
    --kw-dock-active-ink: var(--dl-on-primary);
    --kw-dock-tip-bg: var(--dl-ink);
    --kw-dock-tip-ink: var(--dl-inset);
    --dl-panel: color-mix(in srgb, var(--dl-surface) 52%, transparent);
    display: grid;
    grid-template-columns: var(--dl-rail) minmax(0, 1fr);
    gap: var(--dl-gap);
    min-height: 100vh;
    padding: 14px;
    color: var(--dl-ink);
    background-color: color-mix(in srgb, var(--dl-bg), var(--dl-amber) var(--dl-backlight-level));
    transition: --dl-backlight-level var(--dl-duration) ease;
    font: 14px/1.35 var(--dl-font-display);
    overflow-wrap: anywhere;
  }
  .dl-workspace [hidden] { display: none; }
  .dl-skip { position: fixed; inset: 2px auto auto 14px; z-index: 6; transform: translateY(-150%); padding: 8px 12px; background: var(--dl-inset); color: var(--dl-ink); }
  .dl-skip:focus { transform: none; }
  .dl-workspace .dl-rail {
    --kw-dock-w-collapsed: var(--dl-rail);
    --kw-dock-bg: var(--dl-panel);
    --kw-dock-low-gpu-bg: var(--dl-panel);
    --kw-dock-shadow: none;
    z-index: 2;
    width: var(--dl-rail);
    justify-content: space-between;
    padding: 12px 8px;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  .dl-brand { width: 44px; height: 44px; margin-inline: auto; display: grid; place-items: center; color: var(--dl-on-primary); background: var(--dl-primary); border-radius: 10px; font: 800 13px var(--dl-font-mono); }
  .dl-rail .kw-rg-dock-group { justify-items: center; gap: 10px; }
  .dl-rail[data-dock-mode] .kw-rg-dock-route { width: 46px; min-width: 0; height: 46px; border: 1.5px solid var(--dl-line); background: var(--dl-inset); transition-property: border-color; }
  .dl-rail[data-dock-mode] .kw-rg-dock-route:hover:not([aria-current]) { border-color: var(--dl-ink); }
  .dl-rail[data-dock-mode] .kw-rg-dock-route[aria-current=page] { border-color: var(--dl-primary); background: var(--dl-primary); }
  .dl-rail .kw-rg-dock-icon { width: auto; height: auto; flex: none; font: 700 11px var(--dl-font-mono); }
  .dl-rail .kw-rg-dock-footer { margin: 0; }
  .dl-rail-status { display: block; text-align: center; color: var(--dl-muted); font: 10px/1.2 var(--dl-font-mono); }

  .dl-stage { min-width: 0; height: calc(100vh - 28px); overflow: auto; }
  .dl-content { min-height: 100%; display: grid; grid-template: "head head" auto "reader charts" 1fr "ledger ledger" auto / minmax(0, 1.05fr) minmax(0, 1.12fr); gap: var(--dl-gap); }
  .dl-stage[data-layout=analytics] .dl-content { grid-template: "head head" auto "charts reader" 1fr "ledger ledger" auto / minmax(0, 1.15fr) minmax(0, 1fr); }
  .dl-stage[data-layout=compact] .dl-content { grid-template: "head head" auto "reader ledger" 1fr "charts ledger" auto / minmax(0, 1.2fr) minmax(0, 1fr); }
  .dl-stage[data-route=notes] .dl-content { grid-template: "head head" auto "ledger ledger" 1fr / minmax(0, 1fr) minmax(0, 1fr); }
  .dl-stage[data-route=log] .dl-content { grid-template: "head head" auto "charts charts" 1fr / minmax(0, 1fr) minmax(0, 1fr); }
  .dl-stage[data-route=focus] .dl-content { grid-template: "head head" auto "reader charts" 1fr / minmax(0, 1fr) minmax(0, 1fr); }
  .dl-content > * { min-width: 0; }

  .dl-workspace .dl-rail, .dl-topbar, .dl-reader, .dl-chart, .dl-ledger, .dl-workspace .dl-dialog { border: 1.5px solid var(--dl-ink); border-radius: var(--dl-radius); }
  .dl-topbar, .dl-reader, .dl-chart, .dl-ledger { background: var(--dl-panel); }
  .dl-topbar { grid-area: head; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--dl-gap); padding: 10px 16px; }
  .dl-heading h1 { font: 700 17px/1.15 var(--dl-font-display); letter-spacing: -.02em; }
  .dl-heading p, .dl-caption { color: var(--dl-muted); font: 12px/1.3 var(--dl-font-mono); }
  .dl-backlight, .dl-top-actions, .dl-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .dl-backlight { gap: 10px; font: 12px/1.3 var(--dl-font-mono); }
  .dl-backlight output { font-weight: 700; }
  .dl-backlight input { width: 120px; min-width: 0; accent-color: var(--dl-primary); }

  .dl-stage button, .dl-dialog button {
    max-width: 100%; min-height: 28px; padding: 5px 12px; border: 1.5px solid var(--dl-ink); border-radius: var(--dl-radius);
    background: var(--dl-inset); color: var(--dl-ink); font: 12px/1.3 var(--dl-font-mono);
    transition: border-color var(--dl-duration) var(--dl-ease);
  }
  .dl-stage button:hover:not(:disabled), .dl-dialog button:hover { border-color: var(--dl-accent); }
  .dl-workspace .dl-primary, .dl-filters button[aria-pressed=true] { background: var(--dl-primary); color: var(--dl-on-primary); border-color: var(--dl-primary); font-weight: 700; }
  .dl-filters { gap: 6px; }
  .dl-filters button { min-height: 22px; padding: 2px 11px; border-color: var(--dl-line); border-radius: 999px; color: var(--dl-muted); background: transparent; }
  .dl-modes { padding: 3px; gap: 4px; border: 1.5px solid var(--dl-line); border-radius: var(--dl-radius); }
  .dl-modes button { padding-inline: 10px; border: 0; border-radius: 8px; }

  .dl-page-footer { display: flex; justify-content: flex-end; padding: 10px 16px 14px; margin-top: 14px; border-top: 1px solid var(--dl-line); }
  .dl-appearance, .dl-layouts, .dl-palettes { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .dl-layouts button, .dl-palettes button, .dl-stage .dl-mode { display: grid; place-items: center; width: 30px; min-height: 30px; padding: 3px; border-color: var(--dl-line); background: transparent; }
  .dl-layouts button[aria-pressed=true], .dl-palettes button[aria-pressed=true] { border-color: var(--dl-ink); background: var(--dl-inset); }
  .dl-palettes button { border-radius: 50%; }
  .dl-palettes i { width: 13px; height: 13px; border-radius: 50%; }

  .dl-reading { grid-area: reader; }
  .dl-reader, .dl-chart { height: 100%; min-width: 0; padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
  .dl-folio, .dl-chart-head { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 8px; padding-bottom: 6px; border-bottom: 1px solid var(--dl-line); color: var(--dl-muted); font: 12px/1.2 var(--dl-font-mono); text-transform: uppercase; }
  .dl-reader h2 { margin: 0 0 12px; font: 700 clamp(24px, 2.8vw, 36px)/1.12 var(--dl-font-display); letter-spacing: -.02em; }
  .dl-passage { color: var(--dl-muted); line-height: 1.5; }
  .dl-excerpts { display: grid; gap: 8px; margin-top: 10px; }
  .dl-stage .dl-excerpts button { display: flex; flex-direction: column; text-align: start; width: 100%; padding: 7px 12px; border: 1.5px solid var(--dl-line); border-radius: 10px; background: color-mix(in srgb, var(--dl-surface) 40%, transparent); }
  .dl-excerpts button strong { font: 700 15px/1.2 var(--dl-font-display); }
  .dl-excerpts button span { color: var(--dl-muted); font: 13px/1.25 var(--dl-font-display); }
  .dl-stage .dl-excerpts [aria-pressed=true] { border-color: var(--dl-ink); background: var(--dl-amber); }
  .dl-excerpts [aria-pressed=true] span { color: var(--dl-ink); }
  .dl-timer, .dl-timer > div { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
  .dl-timer { margin-top: auto; padding-top: 10px; border-top: 1px dashed var(--dl-line); }
  .dl-timer .dl-caption { text-transform: uppercase; }
  .dl-timer strong { font-size: 18px; }

  .dl-analytics { grid-area: charts; display: grid; grid-template: auto 1fr / minmax(0, .9fr) minmax(0, 1.1fr); gap: var(--dl-gap); }
  .dl-week-chart { grid-column: 1 / -1; }
  .dl-chart h2 { font: inherit; }
  .dl-chart-head strong { color: var(--dl-ink); }
  .dl-chart-head [data-glyph-value], .dl-chart-head [data-glyph-value] > div {
    --kw-border: transparent; --kw-surface: transparent; --kw-bg: transparent;
    display: block !important; width: auto !important; min-height: 0 !important; padding: 0 !important; border: 0 !important;
  }
  .dl-chart-head [data-glyph-value] > header { display: none !important; }
  .dl-chart-head .kw-egr-readout { font: 700 12px/1.2 var(--dl-font-mono) !important; letter-spacing: normal !important; }
  .dl-chart-head .kw-egr-readout::after { content: ' MIN'; white-space: pre; }
  .dl-bars { display: block; width: 100%; height: auto; }
  .dl-bars line, .dl-bars rect { stroke: var(--dl-ink); stroke-width: 1.5; }
  .dl-bars rect { fill: var(--dl-amber); }
  .dl-bars rect[data-peak=true] { fill: var(--dl-ink); }
  .dl-bars text { text-anchor: middle; fill: var(--dl-ink); font: 9px var(--dl-font-mono); }
  .dl-bars text:last-child { fill: var(--dl-muted); }
  .dl-focus-chart svg { display: block; width: min(146px, 85%); align-self: center; margin-block: 6px; }
  .dl-focus-chart circle { fill: none; stroke-width: 10; }
  .dl-track { stroke: var(--dl-line); }
  .dl-arc { stroke: var(--dl-ink); }
  .dl-focus-chart text { fill: var(--dl-ink); font: 700 16px var(--dl-font-mono); }
  .dl-chart-foot { margin-top: auto; padding-top: 8px; border-top: 1px dashed var(--dl-line); color: var(--dl-muted); font: 11px/1.3 var(--dl-font-mono); text-transform: uppercase; }
  .dl-heat { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .dl-heat span { display: grid; place-items: center; height: 30px; border: 1px solid var(--dl-line); border-radius: 5px; font: 10px var(--dl-font-mono); }
  .dl-heat [data-level]:not([data-level="0"]) { border-color: var(--dl-ink); }
  .dl-heat [data-level="1"] { background: var(--dl-inset); }
  .dl-heat [data-level="2"] { background: var(--dl-amber); border-color: color-mix(in srgb, var(--dl-ink), var(--dl-shade) 25%); }
  .dl-heat [data-level="3"] { background: var(--dl-primary); color: var(--dl-on-primary); font-weight: 700; }

  .dl-ledger { grid-area: ledger; padding: 12px 16px; align-self: start; }
  .dl-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .dl-card-head h2 { font-size: 15px; }
  .dl-entries { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: var(--dl-gap); margin-top: 10px; }
  .dl-entries li { min-width: 0; padding: 10px 12px; border: 1.5px solid var(--dl-ink); border-radius: 10px; background: color-mix(in srgb, var(--dl-inset), var(--dl-tint) 8%); }
  .dl-entries li > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; }
  .dl-entries span, .dl-entries li p { color: var(--dl-muted); font: 11px/1.4 var(--dl-font-mono); }
  .dl-entries span:first-child { text-transform: uppercase; }
  .dl-entries h3 { font: 700 15px/1.45 var(--dl-font-display); }
  .dl-entries blockquote { margin-block: 7px; }
  .dl-stage[data-layout=compact] .dl-entries, .dl-stage[data-route=notes] .dl-entries { grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); }

  @media (max-width: 1120px) {
    .dl-stage[data-layout] .dl-content { grid-template: "head" "reader" "charts" "ledger" / minmax(0, 1fr); }
    .dl-stage[data-layout=analytics] .dl-content { grid-template-areas: "head" "charts" "reader" "ledger"; }
    .dl-stage[data-layout=compact] .dl-content { grid-template-areas: "head" "ledger" "reader" "charts"; }
    .dl-stage[data-route=notes] .dl-content { grid-template-areas: "head" "ledger"; }
    .dl-stage[data-route=log] .dl-content { grid-template-areas: "head" "charts"; }
    .dl-stage[data-route=focus] .dl-content { grid-template-areas: "head" "reader" "charts"; }
  }
  @media (max-width: 740px) {
    .dl-workspace { grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 10px; }
    .dl-workspace .dl-rail { width: 100%; flex-flow: row nowrap; align-items: center; padding: 8px 10px; }
    .dl-brand { width: 36px; height: 36px; }
    .dl-rail .kw-rg-dock-nav { flex: 0 1 auto; overflow: visible; }
    .dl-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
    .dl-rail[data-dock-mode] .kw-rg-dock-route { width: 42px; height: 38px; min-height: 38px; }
    .dl-stage { height: auto; overflow: visible; }
    .dl-content { min-height: 100vh; }
    .dl-analytics { grid-template-columns: minmax(0, 1fr); }
  }

  .dl-dialog { width: min(430px, calc(100% - 28px)); max-height: 88vh; padding: 22px; border: 1px solid var(--dl-line); border-radius: var(--dl-radius); background: var(--dl-surface); color: var(--dl-ink); font: inherit; }
  .dl-dialog::backdrop { background-color: rgb(19 18 20 / .58); }
  .dl-dialog form { display: grid; gap: 13px; margin-top: 20px; }
  .dl-dialog label { display: grid; align-content: start; gap: 5px; min-width: 0; color: var(--dl-muted); font-size: 13px; font-weight: 650; }
  .dl-dialog :is(input, select, textarea) { display: block; width: 100%; min-width: 0; padding: 9px; border: 1px solid var(--dl-line); border-radius: 5px; background: var(--dl-inset); color: var(--dl-ink); }
  .dl-dialog textarea { resize: vertical; }
  .dl-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .dl-toast { position: fixed; z-index: 5; inset: auto 18px 18px auto; max-width: calc(100% - 36px); border-radius: 7px; background: var(--dl-surface); color: var(--dl-ink); }
  .dl-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--dl-line); box-shadow: 0 4px 15px #0002; }
  .dl-workspace button:disabled { color: var(--dl-muted); cursor: default; }

  @media (prefers-reduced-motion: reduce) {
    .dl-workspace *, .dl-workspace *::before, .dl-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
  .dl-workspace[data-reduced-motion=true] *, .dl-workspace[data-reduced-motion=true] *::before, .dl-workspace[data-reduced-motion=true] *::after { animation: none; transition: none; }
  .dl-workspace[data-reduced-motion=true] { transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .dl-workspace { transition: none; }
  }
}
@layer locked-eu-guard {
  .dl-workspace [data-kaiwu-active=true] { outline: 2px solid var(--dl-accent); outline-offset: -2px; }
  .dl-workspace :is(button, a, input, select, textarea, summary):focus-visible { outline: 2px solid var(--dl-accent); outline-offset: 2px; }
}
`;
