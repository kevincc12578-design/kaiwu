import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { RESEND_THEME_CSS } from './resend-theme.js';

export const RESEND_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  body:has(.rs-root) { margin: 0; }
  .rs-root, .rs-root *, .rs-root *::before, .rs-root *::after { box-sizing: border-box; }
  .rs-root :where(h1,h2,h3,p,ol,ul,dl,dd,pre) { margin: 0; }
  .rs-root :where(ul,ol) { padding: 0; list-style: none; }
  .rs-root :where(button,input) { font: inherit; color: inherit; }
  .rs-root button { cursor: pointer; }
}
${RESEND_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .rs-root {
    --kw-bg: var(--rs-canvas); --kw-surface: var(--rs-panel); --kw-surface-elevated: var(--rs-raised);
    --kw-border: var(--rs-line); --kw-ink: var(--rs-ink); --kw-ink-muted: var(--rs-muted);
    --kw-accent: var(--rs-accent); --kw-accent-ink: var(--rs-accent-ink);
    --kw-font-sans: var(--rs-font-body); --kw-font-mono: var(--rs-font-mono);
    --kw-radius-md: var(--rs-radius); --kw-radius-lg: var(--rs-radius);
    --kw-dock-ink: var(--rs-ink); --kw-dock-ink-muted: var(--rs-muted); --kw-dock-border: var(--rs-line);
    --kw-dock-active-ink: var(--rs-ink); --kw-dock-segment-bg: color-mix(in srgb, var(--rs-ink) 9%, var(--rs-raised));
    --kw-dock-hover-bg: var(--rs-raised);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh; padding-block: 18px 28px;
    background-color: var(--rs-canvas); color: var(--rs-ink); font: 400 14px/1.5 var(--rs-font-body);
    background-image: radial-gradient(ellipse 40% 340px at 50% 70px, rgb(255 255 255 / .065), transparent 95%),
      radial-gradient(ellipse 52% 420px at 50% 100px, color-mix(in srgb, var(--rs-accent) 6%, transparent), transparent 94%);
  }
  .rs-topbar, .rs-stage { width: min(calc(100% - 2 * var(--rs-gutter)), var(--rs-maxw)); margin-inline: auto; }
  .rs-topbar { display: grid; grid-template-columns: auto minmax(0,1fr) auto; align-items: center;
    gap: var(--rs-gap); padding: 10px 14px; border: 1px solid var(--rs-line); border-radius: var(--rs-radius);
    background: color-mix(in srgb, var(--rs-panel) 85%, transparent); backdrop-filter: blur(8px); }
  .rs-brand, .rs-actions, .rs-appearance, .rs-layouts, .rs-swatches { display: flex; align-items: center; }
  .rs-actions { gap: 8px; flex-wrap: wrap; }
  .rs-brand { gap: 10px; }
  .rs-brand > span { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px;
    border: 1px solid color-mix(in srgb, var(--rs-ink) 30%, var(--rs-line)); font-size: 13px; font-weight: 800;
    background: linear-gradient(135deg, color-mix(in srgb, var(--rs-ink) 12%, var(--rs-raised)), var(--rs-canvas)); }
  .rs-topbar .rs-modes { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px; padding: 0; border: 0; background: transparent; }
  .rs-modes .kw-rg-dock-segment-indicator { display: none; }
  .rs-topbar .kw-rg-dock-segment { min-height: 29px; padding: 5px 12px; color: var(--rs-muted);
    border: 1px solid transparent; border-radius: 8px; font: 600 13px/1.2 var(--rs-font-body);
    transition: background 200ms var(--rs-ease); }
  .rs-topbar .kw-rg-dock-segment:is(:hover,[aria-selected=true]) { color: var(--rs-ink); background: var(--rs-raised); border-color: var(--rs-line); }

  .rs-button, .rs-dialog input { border: 1px solid var(--rs-line); border-radius: 9px; background: var(--rs-panel); color: var(--rs-ink); }
  .rs-button { display: inline-flex; justify-content: center; align-items: center; min-height: 30px; padding: 5px 13px;
    white-space: nowrap; font: 600 12.5px/1.35 var(--rs-font-body); }
  .rs-root button:hover:not(:disabled) { border-color: var(--rs-signal); }
  .rs-root .rs-primary { background: var(--rs-accent); color: var(--rs-accent-ink); border-color: var(--rs-accent); }
  .rs-root .rs-top-send { background: var(--rs-ink); color: var(--rs-canvas); border-color: var(--rs-ink); }
  .rs-root .rs-send { background: var(--rs-tint); color: var(--rs-accent); border-color: var(--rs-accent); }
  .rs-skip { position: absolute; left: 12px; top: 8px; transform: translateY(-160%); z-index: 10;
    background: var(--rs-panel); color: var(--rs-ink); padding: 6px 10px; border: 1px solid var(--rs-line); }
  .rs-skip:focus { transform: none; }

  .rs-stage { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); align-items: start; align-content: start;
    column-gap: var(--rs-gap); row-gap: calc(var(--rs-gap) + 6px); grid-template-rows: auto auto auto minmax(0,1fr) auto;
    min-height: calc(100vh - 29px); margin-block-start: calc(var(--rs-gap) + 6px); }
  .rs-stage > * { min-width: 0; }
  .rs-hero { grid-column: 1/-1; text-align: center; padding: 10px 0 4px; }
  .rs-environment { display: inline-block; max-width: 100%; padding: 4px 12px; border: 1px solid var(--rs-line); border-radius: 999px;
    color: var(--rs-muted); background: var(--rs-panel); font: 500 11px/1.5 var(--rs-font-mono); letter-spacing: .14em; }
  .rs-hero h1 { max-width: 760px; margin: 14px auto 10px; color: var(--rs-ink);
    font: 700 clamp(32px,3.8vw,52px)/1.06 var(--rs-font-display); letter-spacing: -.03em; }
  html:not([data-theme=light]) .rs-hero h1 { background: linear-gradient(180deg, #ffffff 0%, #8b8d98 100%);
    background-clip: text; color: transparent; }
  .rs-hero p:not(.rs-environment) { max-width: 620px; margin-inline: auto; color: var(--rs-muted); }

  .rs-console { grid-column: 1/-1; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: var(--rs-gap); align-items: stretch; }
  .rs-panel { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 16px;
    background: var(--rs-panel); border: 1px solid var(--rs-line); border-radius: var(--rs-radius); }
  .rs-panel-head, .rs-filter-list { display: flex; align-items: center; flex-wrap: wrap; }
  .rs-panel-head { justify-content: space-between; gap: 8px; }
  .rs-panel-head h2 { font-size: 14px; line-height: 1.25; font-weight: 680; letter-spacing: -.018em; }
  .rs-stream .rs-panel-head h2 { color: var(--rs-muted); font: 500 11px/1.5 var(--rs-font-mono); letter-spacing: .08em; }
  .rs-sdk { position: relative; isolation: isolate; }
  .rs-sdk[data-sheen=active]::before { content: ''; position: absolute; z-index: -1; inset: 0; border-radius: inherit; pointer-events: none;
    background: radial-gradient(220px circle at var(--kw-sheen-x) var(--kw-sheen-y),
      color-mix(in srgb, var(--rs-accent) 7%, transparent), transparent); }
  .rs-languages.kw-rg-dock-segments { display: inline-grid; width: 227px; max-width: 100%; border-radius: 9px; }
  .rs-languages .kw-rg-dock-segment { min-height: 24px; padding: 4px 5px; font: 600 12px/1.3 var(--rs-font-body); }
  .rs-languages .kw-rg-dock-segment-indicator { border-radius: 6px; }
  .rs-code-box, .rs-log li, .rs-webhook-list li { color: var(--rs-ink);
    background: color-mix(in srgb, var(--rs-canvas) 60%, var(--rs-panel)); border: 1px solid var(--rs-line); border-radius: 9px; }
  .rs-code-box { min-width: 0; max-width: 100%; overflow: auto; }
  .rs-code-box pre { padding: 14px; min-height: 170px; min-width: 100%; width: max-content; font: 400 12.5px/1.55 var(--rs-font-mono); tab-size: 2; }
  .rs-code-box code { font: inherit; }
  .rs-code-box pre { animation: rs-code-enter 180ms var(--rs-ease); }
  @keyframes rs-code-enter { from { opacity: .65; } to { opacity: 1; } }

  .rs-http, .rs-state { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 999px;
    color: var(--rs-good); background: var(--rs-tint); font: 500 11px/1.45 var(--rs-font-mono); }
  .rs-reel { position: relative; width: 7ch; height: 14px; --kw-ink: var(--rs-good); --kw-bg: transparent;
    --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .rs-reel > section { position: absolute; inset: 0; padding: 0 !important; pointer-events: none; }
  .rs-reel > section > header { display: none !important; }
  .rs-reel > section > div { visibility: hidden; }
  .rs-reel .kw-egr-readout { position: absolute; top: 50%; left: 0; transform: translateY(-50%);
    font-size: 11px !important; font-weight: 500 !important; visibility: visible; }
  .rs-log, .rs-webhook-list { display: grid; gap: 8px; max-height: 220px; overflow: auto; }
  .rs-log li, .rs-webhook-list li { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap;
    gap: 6px 8px; padding: 9px 12px; overflow-wrap: anywhere; font: 500 11.5px/1.5 var(--rs-font-mono); }
  .rs-log li code { font: inherit; }
  .rs-log li b { color: var(--rs-good); font-size: 11px; font-weight: 600; }
  .rs-filter-list { gap: 5px; }
  .rs-filter-list .rs-button { min-height: 23px; padding: 3px 7px; border-radius: 6px; font: 500 11px/1.25 var(--rs-font-body); color: var(--rs-muted); }
  .rs-filter-list .rs-button[aria-pressed=true] { background: var(--rs-accent); color: var(--rs-accent-ink); border-color: var(--rs-accent); }
  .rs-webhook-list .rs-state { gap: 4px; padding: 3px 8px; }
  .rs-state[data-state=opened] { color: var(--rs-signal); background: color-mix(in srgb, var(--rs-signal) 12%, var(--rs-panel)); }
  .rs-state[data-state=clicked] { color: var(--rs-ink); background: var(--rs-raised); }
  .rs-state[data-state=bounced] { color: var(--rs-warn); background: color-mix(in srgb, var(--rs-warn) 12%, var(--rs-panel)); }

  .rs-preview { align-self: stretch; }
  .rs-message { padding: 20px; border: 1px solid var(--rs-line); border-radius: 10px; background: #0f0f13; color: #ededef; }
  .rs-message[data-preview-theme=light] { background: #fafafa; color: #111827; border-color: #d4d4d8; }
  .rs-message-brand { color: #10b981; font: 500 10.5px/1.4 var(--rs-font-mono); letter-spacing: .1em; }
  .rs-message strong { display: block; margin: 8px 0 6px; font: 700 17px/1.35 var(--rs-font-display); }
  .rs-message p { font-size: 13px; }
  .rs-message details { margin-top: 12px; font-size: 12.5px; }
  .rs-message summary { display: inline-block; padding: 7px 12px; border-radius: 8px; cursor: pointer; font-weight: 700;
    color: #02140c; background: #10b981; }
  .rs-message[data-preview-theme=light] .rs-message-brand { color: #176345; }
  .rs-message[data-preview-theme=light] summary { color: white; background: #176345; }
  .rs-message dl { display: grid; grid-template-columns: auto minmax(0,1fr); gap: 2px 9px; padding-top: 7px; overflow-wrap: anywhere; }

  .rs-stage[data-layout=preview] { grid-template-columns: minmax(0,.92fr) minmax(0,1.18fr); }
  .rs-stage[data-layout=preview][data-mode=testmode] .rs-preview { grid-row: 2; grid-column: 1; }
  .rs-stage[data-layout=preview][data-mode=testmode] .rs-hooks { grid-row: 2; grid-column: 2; }
  .rs-stage[data-layout=compact] { grid-template-columns: minmax(0,1.3fr) minmax(0,1fr); }
  .rs-stage[data-layout=compact][data-mode=testmode] .rs-console { grid-column: 1; grid-row: 2/4; grid-template-columns: minmax(0,1fr); }
  .rs-stage[data-layout=compact][data-mode=testmode] :is(.rs-hooks,.rs-preview) { grid-column: 2; }
  .rs-stage[data-mode=webhooks] .rs-hooks, .rs-stage[data-mode=reactemail] .rs-preview { grid-column: 1/-1; }
  .rs-stage[data-mode=reactemail] .rs-message { width: min(100%,580px); margin-inline: auto; }
  .rs-footer { grid-column: 1/-1; grid-row: 5; display: flex; justify-content: flex-end; padding-top: 10px;
    border-top: 1px solid var(--rs-line); }
  .rs-appearance { flex-wrap: wrap; gap: 8px; }
  .rs-layouts,.rs-swatches { gap: 2px; }
  .rs-tool,.rs-swatch { display: grid; place-items: center; padding: 0; width: 29px; height: 29px; border: 1px solid var(--rs-line);
    border-radius: 5px; background: var(--rs-panel); color: var(--rs-ink); }
  .rs-swatch { width: 24px; border-color: transparent; background: transparent; }
  .rs-swatch i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid var(--rs-muted); }
  .rs-swatch[aria-pressed=true] { border-color: var(--rs-muted); }
  .rs-tool[aria-pressed=true] { background: var(--rs-raised); border-color: var(--rs-muted); }

  .rs-dialog { max-width: min(92vw, 470px); width: 420px; padding: 20px; border-radius: var(--rs-radius);
    border: 1px solid var(--rs-line); background: var(--rs-panel); color: var(--rs-ink); box-shadow: 0 16px 64px #0005; }
  .rs-dialog::backdrop { background: #11182188; }
  .rs-dialog header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-block-end: 16px; }
  .rs-dialog h2 { font-size: 20px; line-height: 1.16; }
  .rs-dialog > :not(header) + * { margin-top: 14px; }
  .rs-dialog label { display: grid; gap: 6px; color: var(--rs-muted); font-size: 13px; }
  .rs-dialog input { width: 100%; padding: 8px; font-family: var(--rs-font-mono); }
  .rs-toast { position: sticky; z-index: 5; bottom: 16px; width: fit-content; max-width: calc(100% - 24px);
    margin: 0 var(--rs-gutter) 0 auto; pointer-events: none; }
  .rs-toast span { display: block; padding: 8px 16px; border-radius: var(--rs-radius); background: var(--rs-accent);
    color: var(--rs-accent-ink); font: 600 13px/1.4 var(--rs-font-body); }

  @media (max-width: 900px) {
    .rs-stage[data-layout], .rs-stage[data-layout] .rs-console { grid-template-columns: minmax(0,1fr); }
    .rs-stage[data-layout] { grid-template-rows: none; min-height: 0; }
    .rs-stage[data-layout][data-mode] :is(.rs-console,.rs-hooks,.rs-preview,.rs-footer) { grid-row: auto; grid-column: 1; }
    .rs-stage[data-layout=preview][data-mode=testmode] .rs-preview, .rs-stage[data-layout=compact][data-mode=testmode] .rs-hooks { order: -1; }
    .rs-stage .rs-hero { order: -2; }
    .rs-stage .rs-footer { order: 1; }
  }
  @media (max-width: 700px) {
    .rs-root { padding-top: 12px; }
    .rs-topbar { grid-template-columns: minmax(0,1fr); gap: 8px; }
    .rs-topbar .rs-modes { justify-content: start; gap: 4px; }
    .rs-topbar .kw-rg-dock-segment { padding-inline: 8px; }
    .rs-panel { padding: 12px; }
    .rs-code-box pre { font-size: 11.5px; }
    .rs-message { padding: 16px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .rs-root [data-kaiwu-active="true"] { outline: 2px solid var(--rs-accent); outline-offset: -2px; }
  .rs-root :where(button,a,input,summary,[tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .rs-root [hidden] { display: none; }
  .rs-root[data-reduced-motion=true] *, .rs-root[data-reduced-motion=true] *::before, .rs-root[data-reduced-motion=true] *::after {
    animation: none; transition: none; scroll-behavior: auto; }
  @media (prefers-reduced-motion: reduce) {
    .rs-root *, .rs-root *::before, .rs-root *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
