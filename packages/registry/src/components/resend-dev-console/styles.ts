import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { RESEND_THEME_CSS } from './resend-theme.js';

export const RESEND_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .rs-root, .rs-root *, .rs-root *::before, .rs-root *::after { box-sizing: border-box; }
  .rs-root :where(h1,h2,h3,p,ul,ol,figure,dl,dd,pre) { margin: 0; }
  .rs-root :where(ul,ol) { padding: 0; list-style: none; }
  .rs-root :where(button,select,input,textarea) { font: inherit; color: inherit; }
  .rs-root button, .rs-root select { cursor: pointer; }
  .rs-root [hidden] { display: none; }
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
    --kw-dock-active-ink: var(--rs-ink); --kw-dock-active-border: var(--rs-signal);
    --kw-dock-segment-bg: var(--rs-raised); --kw-dock-hover-bg: var(--rs-panel);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background-color: var(--rs-canvas); color: var(--rs-ink); font: 450 14px/1.45 var(--rs-font-body);
  }
  .rs-topbar { display: flex; align-items: center; gap: 14px; position: relative; z-index: 2;
    padding: 9px var(--rs-gutter); min-height: 52px; background-color: var(--rs-panel); border-block-end: 1px solid var(--rs-line); }
  .rs-brand, .rs-appearance, .rs-layouts, .rs-swatches { display: flex; align-items: center; }
  .rs-brand { flex: none; gap: 8px; }
  .rs-brand strong { font-size: 22px; letter-spacing: -.06em; line-height: 1; }
  .rs-appearance { margin-inline-start: auto; gap: 8px; }
  .rs-layouts,.rs-swatches { gap: 2px; }
  .rs-tool,.rs-swatch,.rs-button,.rs-root select,.rs-dialog input {
    border: 1px solid var(--rs-line); border-radius: var(--rs-radius); background-color: var(--rs-panel); color: var(--rs-ink); }
  .rs-tool,.rs-swatch { padding: 0; display: grid; place-items: center; width: 29px; height: 29px; }
  .rs-swatch { width: 22px; border: 1px solid transparent; background: transparent; }
  .rs-swatch i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid var(--rs-muted); }
  .rs-swatch[aria-pressed="true"] { border-color: var(--rs-muted); }
  .rs-tool[aria-pressed="true"],.rs-button[aria-pressed="true"] { background-color: var(--rs-raised); border-color: var(--rs-muted); }
  .rs-button,.rs-root select { min-height: 30px; padding: 4px 11px; font-size: 12px; font-weight: 600; line-height: 1.35; }
  .rs-button { display: inline-flex; justify-content: center; align-items: center; gap: 6px; }
  .rs-root button:hover:not(:disabled) { border-color: var(--rs-signal); }
  .rs-root button:disabled { color: var(--rs-muted); cursor: default; }
  .rs-root .rs-primary { background: var(--rs-accent); color: var(--rs-accent-ink); border-color: var(--rs-accent); }
  .rs-root .rs-primary:hover:not(:disabled) { border-color: var(--rs-ink); }
  .rs-skip { position: absolute; left: 12px; top: 8px; transform: translateY(-160%); z-index: 10;
    background: var(--rs-panel); color: var(--rs-ink); padding: 6px 10px; border: 1px solid var(--rs-line); }
  .rs-skip:focus { transform: none; }
  .rs-root [data-glyph-value] > header > span:last-child { display: none; }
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
  .rs-root { background-image: radial-gradient(ellipse 40% 240px at 61% 0%,#ffffff0f,transparent 88%),
    radial-gradient(ellipse 49% 250px at 70% 34px,color-mix(in srgb,var(--rs-signal) 9%,transparent),transparent 84%); }
  .rs-topbar { min-height: 55px; padding-block: 7px; gap: clamp(12px,1.8vw,28px); }
  .rs-brand { padding-inline-end: 16px; border-right: 1px solid var(--rs-line); }
  .rs-brand strong { font: 610 23px/1 var(--rs-font-body); }
  .rs-modes { width: min(330px,38vw); }
  .rs-root .kw-rg-dock-segment { font: 600 12px/1.35 var(--rs-font-body); }
  .rs-tool,.rs-swatch { border-radius: 5px; }
  .rs-button { border-radius: 6px; }
  .rs-stage { max-width: var(--rs-maxw); padding: 0 var(--rs-gutter) 32px; margin-inline: auto; display: grid;
    grid-template-columns: minmax(0,1.3fr) minmax(0,1fr); align-items: start; gap: var(--rs-gap); }
  .rs-hero { grid-column: 1/-1; position: relative; isolation: isolate; display: flex; align-items: center; justify-content: space-between;
    gap: 18px; padding: clamp(22px,3vw,38px) 0 9px; min-width: 0; }
  .rs-hero::before { content: ''; pointer-events: none; position: absolute; z-index: -1; inset: 0 2% 8%;
    background: radial-gradient(ellipse 31% 95% at 76% -20%,#ffffff18,transparent 99%),
    radial-gradient(ellipse 33% 95% at 79% -5%,color-mix(in srgb,var(--rs-good) 14%,transparent),transparent 97%); }
  .rs-hero h1 { font: 500 clamp(40px,5vw,72px)/1.06 var(--rs-font-display); letter-spacing: -.07em; color: var(--rs-ink); margin-block: 5px; }
  .rs-hero p { max-width: 66ch; color: var(--rs-muted); }
  .rs-environment,.rs-file,.rs-state,.rs-http,.rs-response > div { font: 550 11px/1.5 var(--rs-font-mono); }
  .rs-environment,.rs-http,.rs-state { display: inline-flex; align-items: center; gap: 7px; }
  .rs-environment i,.rs-state i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background-color: var(--rs-good); }
  .rs-envelope-art { width: clamp(150px,18vw,230px); height: 106px; flex: none; }
  .rs-console { grid-column: 1/-1; display: grid; grid-template-columns: minmax(0,1.15fr) minmax(0,1fr); gap: var(--rs-gap); align-items: stretch; }
  .rs-panel { min-width: 0; background: var(--rs-panel); border: 1px solid var(--rs-line); border-radius: var(--rs-radius); }
  .rs-panel-head,.rs-response,.rs-filterbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .rs-panel-head { padding: 12px 16px; border-bottom: 1px solid var(--rs-line); }
  .rs-panel-head h2 { font-size: 16px; font-weight: 620; letter-spacing: -.035em; }
  .rs-file { color: var(--rs-muted); }
  .rs-sdk[data-sheen="active"] .rs-panel-head { background: radial-gradient(at var(--kw-sheen-x) var(--kw-sheen-y),var(--rs-tint),transparent 85%); }
  .rs-languages.kw-rg-dock-segments { display: grid; width: fit-content; margin: 10px 14px 0; border-radius: 7px; }
  .rs-languages .kw-rg-dock-segment { min-height: 26px; padding: 4px 9px; }
  .rs-languages .kw-rg-dock-segment-indicator { border-radius: 4px; }
  .rs-code-box { min-width: 0; max-width: 100%; overflow: auto; margin: 8px 13px 12px; border-inline-start: 2px solid var(--rs-tint); }
  .rs-code-box pre { padding: 3px 8px 5px 0; width: max-content; min-width: 100%; font: 500 12px/1.55 var(--rs-font-mono); tab-size: 2; }
  .rs-code-box code { font: inherit; }
  .rs-code-box pre { animation: rs-code-enter 180ms var(--rs-ease); }
  @keyframes rs-code-enter { from { transform: translateX(6px); } to { transform: translateX(0); } }
  .rs-line > i { display: inline-block; padding-right: 10px; width: 30px; text-align: right; color: var(--rs-muted); font-style: normal; user-select: none; }
  .rs-literal { color: var(--rs-good); } .rs-keyword { color: var(--rs-signal); }
  .rs-http,.rs-state { color: var(--rs-good); }
  .rs-response { padding: 15px 16px; border-bottom: 1px solid var(--rs-line); }
  .rs-response > div { font-size: 13px; } .rs-response > div > span { color: var(--rs-good); }
  .rs-receipts { display: grid; grid-template-columns: minmax(138px,.8fr) minmax(0,1.2fr); align-items: start; gap: 10px; padding: 14px; }
  .rs-receipts [data-glyph-value] { --kw-bg: var(--rs-panel); --kw-surface: var(--rs-raised); --kw-border: transparent; }
  .rs-log { max-height: 172px; min-width: 0; overflow: auto; }
  .rs-log li { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 3px 8px; padding: 7px 0; font: 500 11px/1.5 var(--rs-font-mono); }
  .rs-log li + li { border-top: 1px solid var(--rs-line); }
  .rs-log li > time { color: var(--rs-muted); grid-column: 1; }
  .rs-log li > b { grid-column: 2; grid-row: 1; color: var(--rs-good); }
  .rs-log li > div { grid-column: 1/-1; overflow-wrap: anywhere; } .rs-log li span { display: block; color: var(--rs-muted); }
  .rs-filterbar { padding: 10px 13px; }
  .rs-filter-list { display: flex; flex-wrap: wrap; gap: 3px; }
  .rs-filter-list .rs-button { min-height: 26px; font-size: 11px; padding: 3px 6px; }
  .rs-filter-list .rs-button[aria-pressed="true"] { border-color: var(--rs-signal); }
  .rs-webhook-list { max-height: 290px; overflow: auto; }
  .rs-webhook-list li { display: grid; align-items: center; grid-template-columns: 1fr minmax(0,1.05fr) auto; gap: 6px; border-top: 1px solid var(--rs-line);
    padding: 9px 15px; overflow-wrap: anywhere; font: 500 12px/1.45 var(--rs-font-mono); }
  .rs-webhook-list time { color: var(--rs-muted); font-size: 11px; }
  .rs-state[data-state="opened"] { color: var(--rs-signal); } .rs-state[data-state="clicked"] { color: var(--rs-ink); }
  .rs-state[data-state="bounced"] { color: var(--rs-warn); } .rs-state i { background-color: currentColor; flex: none; }
  .rs-preview { align-self: stretch; }
  .rs-message { position: relative; margin: 12px; padding: 15px 18px; border: 1px solid var(--rs-line); border-radius: 7px;
    background-color: #f7f5ec; color: #202825; }
  .rs-message[data-preview-theme="dark"] { background-color: #171e1c; color: #f4f5e9; }
  .rs-message-mark { float: right; width: 29px; margin-left: 8px; }
  .rs-message strong { font: 500 clamp(24px,2vw,30px)/1.1 var(--rs-font-display); letter-spacing: -.05em; }
  .rs-message p { margin-top: 8px; font-size: 12px; max-width: 40ch; }
  .rs-message details { margin-top: 10px; font-size: 11px; }
  .rs-message summary { cursor: pointer; font-weight: 650; }
  .rs-message dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 9px; padding-top: 7px; }
  .rs-stage[data-layout="preview"] { grid-template-columns: minmax(0,.92fr) minmax(0,1.18fr); }
  .rs-stage[data-layout="preview"] .rs-preview { grid-row: 2; grid-column: 1; }
  .rs-stage[data-layout="preview"] .rs-hooks { grid-row: 2; grid-column: 2; }
  .rs-stage[data-layout="compact"] { grid-template-columns: minmax(0,1.3fr) minmax(0,1fr); }
  .rs-stage[data-layout="compact"] .rs-console { grid-column: 1; grid-row: 2/4; grid-template-columns: minmax(0,1fr); }
  .rs-stage[data-layout="compact"] .rs-hooks,.rs-stage[data-layout="compact"] .rs-preview { grid-column: 2; }
  .rs-stage[data-mode="webhooks"] .rs-hooks,.rs-stage[data-mode="reactemail"] .rs-preview { grid-column: 1/-1; }
  .rs-stage[data-mode="reactemail"] .rs-message { max-width: 580px; padding: 35px; margin: 20px auto; }
  @media (max-width: 960px) {
    .rs-topbar { gap: 10px; } .rs-brand { padding-inline-end: 9px; }
    .rs-receipts { grid-template-columns: minmax(0,1fr); }
    .rs-receipts .rs-log { max-height: 116px; }
    .rs-log li { grid-template-columns: auto minmax(0,1fr) auto; } .rs-log li > div { grid-column: 2; } .rs-log li > b { grid-column: 3; }
    .rs-webhook-list li { grid-template-columns: 1fr auto; } .rs-webhook-list li > span:nth-child(2) { grid-column: 1; }
    .rs-webhook-list li > time { grid-column: 2; grid-row: 1; } .rs-tool { width: 25px; }
  }
  @media (max-width: 740px) {
    .rs-topbar { flex-wrap: wrap; padding-inline: 10px; gap: 7px; }
    .rs-appearance { gap: 3px; } .rs-swatch { width: 17px; }
    .rs-modes.kw-rg-dock-segments { width: 100%; order: 3; }
    .rs-stage,.rs-stage[data-layout="preview"],.rs-stage[data-layout="compact"],.rs-console { grid-template-columns: minmax(0,1fr); }
    .rs-stage[data-layout] .rs-console,.rs-stage[data-layout] .rs-hooks,.rs-stage[data-layout] .rs-preview { grid-column: 1; grid-row: auto; }
    .rs-stage[data-layout="preview"] .rs-preview { order: -1; } .rs-stage[data-layout="preview"] .rs-hero { order: -2; }
    .rs-stage[data-layout="compact"] .rs-hooks { order: -1; } .rs-stage[data-layout="compact"] .rs-hero { order: -2; }
    .rs-hero { padding-top: 18px; } .rs-envelope-art { display: none; }
    .rs-panel-head { padding-inline: 12px; } .rs-receipts { grid-template-columns: minmax(115px,.8fr) minmax(0,1.2fr); gap: 8px; padding: 10px; }
    .rs-log li { grid-template-columns: minmax(0,1fr) auto; } .rs-log li > div { grid-column: 1/-1; } .rs-log li > b { grid-column: 2; }
    .rs-code-box pre { font-size: 11px; } .rs-stage[data-mode="reactemail"] .rs-message { margin: 12px; padding: 18px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .rs-root [data-kaiwu-active="true"] { outline: 2px solid var(--rs-signal); outline-offset: -2px; }
  .rs-root :where(button,a,input,select,textarea,summary,[tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .rs-root [hidden] { display: none; }
  .rs-root[data-reduced-motion="true"] *, .rs-root[data-reduced-motion="true"] *::before, .rs-root[data-reduced-motion="true"] *::after { animation: none; transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .rs-root *, .rs-root *::before, .rs-root *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
