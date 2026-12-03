import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { AXIOM_THEME_CSS } from './axiom-theme.js';

export const AXIOM_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .ax-root, .ax-root *, .ax-root *::before, .ax-root *::after { box-sizing: border-box; }
  .ax-root :where(h1, h2, p, figure) { margin: 0; }
  .ax-root :where(button, select, input, textarea) { font: inherit; color: inherit; }
  .ax-root :where(button, select) { cursor: pointer; }
}
${AXIOM_THEME_CSS}
@layer base-layout.kaiwu-dock {
  ${REFRACTIVE_GLASS_DOCK_CSS}
}
@layer base-layout {
  .ax-root {
    --kw-bg: var(--ax-canvas);
    --kw-surface: var(--ax-panel);
    --kw-surface-elevated: var(--ax-raised);
    --kw-border: var(--ax-line);
    --kw-ink: var(--ax-ink);
    --kw-ink-muted: var(--ax-muted);
    --kw-accent: var(--ax-accent);
    --kw-accent-ink: var(--ax-accent-ink);
    --kw-font-sans: var(--ax-font-body);
    --kw-font-mono: var(--ax-font-mono);
    --kw-radius-md: var(--ax-radius);
    --kw-radius-lg: var(--ax-radius);
    --ax-grid-line: color-mix(in srgb, var(--ax-line) 22%, transparent);
    --ax-recess: color-mix(in srgb, var(--ax-canvas) 60%, var(--ax-panel));
    --ax-transition: 190ms var(--ax-ease);
    min-width: 0;
    min-height: 100vh;
    padding: 16px var(--ax-gutter) 44px;
    background-color: var(--ax-canvas);
    background-image:
      linear-gradient(to right, var(--ax-grid-line) 1px, transparent 1px),
      linear-gradient(to bottom, var(--ax-grid-line) 1px, transparent 1px);
    background-size: 56px 56px;
    color: var(--ax-ink);
    font: 13.5px/1.5 var(--ax-font-body);
    -webkit-font-smoothing: antialiased;
  }
  .ax-root[data-layout="stream"] { --ax-maxw: 1344px; }
  .ax-root[data-layout="compact"] .ax-stage { gap: 14px; }
  .ax-root[data-layout="compact"] .ax-topbar { padding-bottom: 14px; }
  .ax-root[data-layout="compact"] .ax-table-wrap :is(th, td) { padding-block: 5px; }
  .ax-skip { position: fixed; left: 16px; top: -60px; z-index: 10;
    padding: 8px 14px; border-radius: var(--ax-radius); background: var(--ax-accent); color: var(--ax-accent-ink); }
  .ax-skip:focus { top: 12px; }

  .ax-topbar, .ax-stage { min-width: 0; max-width: var(--ax-maxw); margin-inline: auto; }
  .ax-topbar { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center;
    gap: var(--ax-gap); padding: 10px 0 26px; }
  .ax-brand { display: flex; align-items: center; gap: 9px; font-size: 14px; letter-spacing: .14em; }
  .ax-brand strong { font-weight: 800; }
  .ax-nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 22px; }
  .ax-nav button { padding: 4px 6px; border: 0; background: transparent; color: var(--ax-muted);
    font: 13.5px Arial, sans-serif; transition: color var(--ax-transition); }
  .ax-nav button:hover, .ax-nav button[aria-current="true"] { color: var(--ax-ink); }
  .ax-auth, .ax-ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .ax-auth { justify-self: end; }
  .ax-button, .ax-root select, .ax-dialog input {
    border: 1px solid var(--ax-line); border-radius: 6px; background-color: var(--ax-canvas); color: var(--ax-ink);
    max-width: 100%;
  }
  .ax-button { padding: 5px 10px; font: 12px Arial, sans-serif; transition: border-color var(--ax-transition), background-color var(--ax-transition); }
  .ax-button:hover:not(:disabled), .ax-root select:hover { border-color: var(--ax-signal); }
  .ax-root button:disabled { color: var(--ax-muted); cursor: default; }
  .ax-ctas .ax-button, .ax-primary { padding: 9px 18px; border-radius: var(--ax-radius);
    background: var(--ax-panel); font-size: 13px; font-weight: 600; }
  .ax-button.ax-primary { background: var(--ax-accent); color: var(--ax-accent-ink); border-color: var(--ax-accent); }
  .ax-button.ax-primary:hover:not(:disabled) { border-color: var(--ax-ink); }
  .ax-button.ax-sign-in { padding: 7px 14px; border-radius: var(--ax-radius); background: transparent; font-size: 12.5px; }

  .ax-stage { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .ax-overview { max-width: 720px; padding-block-end: 10px; }
  .ax-overview h1 { margin-block-end: 14px; color: var(--ax-ink);
    font: 600 clamp(34px, 4vw, 54px)/1.06 var(--ax-font-display); letter-spacing: -.03em; }
  .ax-overview p { max-width: 56ch; margin-block-end: 22px; color: var(--ax-muted); font-size: 15px; }

  .ax-hud { min-width: 0; overflow: hidden; border: 1px solid var(--ax-line); border-radius: var(--ax-radius);
    background: var(--ax-panel); box-shadow: 0 20px 50px rgb(0 0 0 / .35); }
  .ax-hud .ax-hud-tabs { display: flex; flex-wrap: wrap; gap: 0; padding: 0; border: 0; border-radius: 0;
    border-block-end: 1px solid var(--ax-line); background: var(--ax-recess); }
  .ax-hud-tabs .kw-rg-dock-segment-indicator { display: none; }
  .ax-hud .ax-hud-tabs .kw-rg-dock-segment { flex: none; min-height: 0; padding: 11px 18px;
    border: 0; border-inline-end: 1px solid var(--ax-line); border-radius: 0;
    color: var(--ax-muted); background: transparent; font: 12px var(--ax-font-mono); }
  .ax-hud .ax-hud-tabs .kw-rg-dock-segment[aria-selected="true"] {
    background: var(--ax-panel); color: var(--ax-ink); box-shadow: inset 0 2px var(--ax-accent);
  }
  .ax-hud-tabs .kw-rg-dock-segment:focus-visible { outline-offset: -3px; }
  .ax-query-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
    padding: 10px 16px; border-block-end: 1px solid var(--ax-line); }
  .ax-modes { display: flex; border: 1px solid var(--ax-line); border-radius: 6px; }
  .ax-modes .ax-button { border: 0; border-radius: 0; padding: 6px 12px; color: var(--ax-muted); font: 11.5px var(--ax-font-mono); }
  .ax-modes .ax-button:first-child { border-radius: 5px 0 0 5px; }
  .ax-modes .ax-button:last-child { border-radius: 0 5px 5px 0; }
  .ax-modes .ax-button[aria-pressed="true"] { background: var(--ax-raised); color: var(--ax-ink); }
  .ax-root select { padding: 6px 10px; font: 12px var(--ax-font-mono); }
  .ax-button.ax-run { display: flex; gap: 7px; align-items: center;
    padding: 6px 14px; background: #fff; color: #050608; font: 700 12px var(--ax-font-mono); }
  .ax-button.ax-run:hover { background: var(--ax-accent); color: var(--ax-accent-ink); }
  .ax-run-meta { margin-inline-start: auto; }
  .ax-run-meta, .ax-meta, .ax-foot, .ax-scanned { color: var(--ax-muted); font: 11px/1.5 var(--ax-font-mono); }

  .ax-editor { background: var(--ax-recess); border-bottom: 1px solid var(--ax-line); }
  .ax-editor-lines { display: grid; grid-template-columns: 40px minmax(0, 1fr); align-items: stretch; }
  .ax-editor-lines textarea, .ax-line-numbers { height: 90.4px; padding-block: 14px; font: 13px/1.6 var(--ax-font-mono); }
  .ax-line-numbers { overflow: auto; scrollbar-width: none; user-select: none;
    color: var(--ax-muted); border-inline-end: 1px solid var(--ax-line); text-align: center; }
  .ax-editor textarea { width: 100%; min-width: 0; padding-inline: 16px; border: none; resize: vertical;
    background-color: transparent; color: var(--ax-signal); tab-size: 2; }
  .ax-root .ax-editor textarea:focus-visible { outline-offset: -2px; }
  .ax-builder { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 16px; border-bottom: 1px solid var(--ax-line); }
  .ax-builder label { display: grid; gap: 3px; color: var(--ax-muted); font: 11px var(--ax-font-mono); }
  .ax-error { padding: 6px 12px; color: var(--ax-warn); }

  .ax-results { display: grid; gap: var(--ax-gap); min-width: 0; padding: 16px; }
  .ax-distribution { display: grid; gap: var(--ax-gap); min-width: 0; }
  .ax-results-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .ax-results-title, .ax-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .ax-results-title { gap: 10px; }
  .ax-results-title h2 { font: 700 12px var(--ax-font-mono); }
  .ax-meta { text-transform: uppercase; }
  .ax-scanned { display: flex; align-items: baseline; gap: .5ch; }
  .ax-scanned .kw-root { width: auto !important; border: 0 !important; padding: 0 !important;
    background: none !important; box-shadow: none !important; }
  .ax-scanned .kw-root > header { display: none !important; }
  .ax-scanned .kw-root > div { min-height: 0 !important; padding: 0 !important; border: 0 !important; background: none !important; }
  .ax-scanned .kw-egr-readout { font: inherit !important; color: inherit !important; }
  .ax-scanned .kw-egr-overlay { color: var(--ax-muted); }
  .ax-filters .ax-filter { padding: 5px 10px; color: var(--ax-muted); font: 11px var(--ax-font-mono); }
  .ax-filters .ax-filter[aria-pressed="true"] { border-color: var(--ax-accent); color: var(--ax-ink); }
  .ax-filters .ax-export { padding: 5px 10px; font-size: 11.5px; background: var(--ax-panel); }
  .ax-bars { height: 92px; display: grid; grid-template-columns: repeat(16, minmax(0, 1fr)); align-items: end;
    gap: 6px; padding: 10px; border: 1px solid var(--ax-line); border-radius: 6px; background: var(--ax-canvas); }
  .ax-bars i { background: var(--ax-accent); border-radius: 2px 2px 0 0; transition: height var(--ax-transition); }
  .ax-bars i:nth-child(5n + 4) { background: color-mix(in srgb, var(--ax-line) 90%, var(--ax-signal)); }

  .ax-events { min-width: 0; }
  .ax-table-wrap { width: 100%; overflow-x: auto; border: 1px solid var(--ax-line); border-radius: 6px; }
  .ax-events table { width: 100%; border-collapse: collapse; text-align: start; white-space: nowrap;
    color: var(--ax-ink); font: 12px/1.5 var(--ax-font-mono); }
  .ax-events th, .ax-events td { padding: 8px 12px; border-block-end: 1px solid var(--ax-line); text-align: start; }
  .ax-events tbody tr:last-child td { border-block-end: 0; }
  .ax-events th { background-color: var(--ax-canvas); color: var(--ax-muted); font-size: 11px; font-weight: 400; }
  .ax-http { color: var(--ax-good); }
  .ax-http[data-error="true"] { color: var(--ax-warn); }
  .ax-foot, .ax-foot > div { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .ax-foot { justify-content: space-between; margin-block-start: 8px; }
  .ax-foot .ax-button { font-size: 11px; }
  .ax-service-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; padding: 16px 16px 0; }
  .ax-service { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; text-align: start; padding: 10px;
    color: var(--ax-ink); background: var(--ax-panel); border: 1px solid var(--ax-line); border-radius: var(--ax-radius); }
  .ax-service:hover { background: var(--ax-tint); }
  .ax-service span { color: var(--ax-muted); font: 11px/1.45 var(--ax-font-mono); }

  .ax-dialog { width: min(460px, calc(100% - 32px)); padding: 20px; border-radius: var(--ax-radius);
    border: 1px solid var(--ax-line); background: var(--ax-panel); color: var(--ax-ink); }
  .ax-dialog::backdrop { background: rgb(5 6 8 / .82); }
  .ax-dialog header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-block-end: 10px; }
  .ax-dialog h2 { font-size: 16px; }
  .ax-dialog > :not(header) + * { margin-top: 14px; }
  .ax-dialog label { display: grid; gap: 6px; color: var(--ax-muted); font-size: 13px; }
  .ax-dialog input { width: 100%; padding: 8px; font-family: var(--ax-font-mono); }
  .ax-toast { position: fixed; z-index: 5; bottom: 16px; right: 16px;
    max-width: calc(100% - 32px); pointer-events: none; }
  .ax-toast span { display: block; padding: 8px 16px; border-radius: var(--ax-radius);
    background: var(--ax-accent); color: var(--ax-accent-ink); font: 600 13px/1.4 var(--ax-font-body); }

  @media (max-width: 940px) {
    .ax-nav { gap: 6px; }
    .ax-service-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 740px) {
    .ax-root { --ax-gutter: 14px; padding-block: 12px 28px; }
    .ax-topbar { grid-template-columns: minmax(0, 1fr) auto; gap: 10px; padding-block-end: 16px; }
    .ax-nav { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; }
    .ax-nav button { padding-inline: 4px; }
    .ax-run-meta { margin-inline-start: 0; }
    .ax-hud .ax-hud-tabs .kw-rg-dock-segment { padding-inline: 9px; font-size: 11px; }
    .ax-query-tools, .ax-results { padding-inline: 10px; }
    .ax-bars { gap: 4px; }
  }
}
@layer locked-eu-guard {
  .ax-root [hidden] { display: none; }
  .ax-root :is([data-kaiwu-active="true"],[data-kw-highlighted="true"]) { outline: 2px solid var(--ax-signal); outline-offset: -2px; }
  .ax-root :where(button, a, input, select, textarea, [tabindex]):focus-visible { outline: 2px solid var(--ax-signal); outline-offset: 2px; }
  .ax-root[data-reduced-motion="true"] *, .ax-root[data-reduced-motion="true"] *::before, .ax-root[data-reduced-motion="true"] *::after { animation: none; transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .ax-root *, .ax-root *::before, .ax-root *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
