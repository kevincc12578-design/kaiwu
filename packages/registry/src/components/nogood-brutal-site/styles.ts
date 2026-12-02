import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { NOGOOD_THEME_CSS } from './nogood-theme.js';

export const NOGOOD_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.ng-surface) { margin: 0; } }
${NOGOOD_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .ng-surface, .ng-surface *, .ng-surface *::before, .ng-surface *::after { box-sizing: border-box; }
  .ng-surface {
    --kw-bg: var(--ng-bg); --kw-surface: var(--ng-panel); --kw-surface-elevated: var(--ng-raised);
    --kw-ink: var(--ng-ink); --kw-ink-muted: var(--ng-muted); --kw-border: var(--ng-line);
    --kw-accent: var(--ng-accent); --kw-accent-ink: var(--ng-accent-ink);
    --kw-font-sans: var(--ng-font-body); --kw-font-mono: var(--ng-font-mono);
    --kw-dock-active-ink: var(--ng-ink); --kw-dock-ink-muted: var(--ng-muted);
    display: flow-root; position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background: var(--ng-bg); color: var(--ng-ink); font: 400 var(--ng-body-size)/1.45 var(--ng-font-body);
    text-align: left; overflow-wrap: anywhere; -webkit-font-smoothing: antialiased;
  }
  .ng-surface :where(h1,h2,h3,p,figure,ul,ol,dl,dd) { margin: 0; }
  .ng-surface :where(button,input,select,textarea) { font: inherit; color: inherit; }
  .ng-surface button { cursor: pointer; }
  .ng-surface :where(button,a,input,select,textarea,[tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .ng-skip { position: absolute; z-index: 5; inset: 4px auto auto 8px; transform: translateY(-160%); padding: 6px 10px;
    background: var(--ng-ink); color: var(--ng-bg); }
  .ng-skip:focus { transform: none; }
  .ng-appearance, .ng-swatches, .ng-layouts { display: flex; align-items: center; flex-wrap: wrap; }
  .ng-appearance { gap: 6px; }
  .ng-appearance button { background-color: var(--ng-panel); color: var(--ng-ink); border: 1px solid var(--ng-line); padding: 0;
    border-radius: 0; font: 600 11px/1.2 var(--ng-font-mono); }
  .ng-swatches button, .ng-theme { display: grid; place-items: center; width: 25px; height: 27px; }
  .ng-swatches { gap: 2px; }
  .ng-swatches i { width: 10px; height: 10px; border-radius: 0; border: 1px solid var(--ng-line); }
  .ng-swatches button[aria-pressed=true] { outline: 1px solid var(--ng-ink); outline-offset: -3px; }
  .ng-theme svg { width: 15px; height: 15px; }
  .ng-layouts { gap: 1px; }
  .ng-layouts button { padding: 6px; }
  .ng-layouts [aria-pressed=true] { color: var(--ng-bg); background: var(--ng-ink); }
  .ng-stage > * { min-width: 0; }
  .ng-reel { position: relative; display: inline-block; flex: none; --kw-bg: transparent; --kw-surface: transparent;
    --kw-border: transparent; --kw-shadow-sm: none; --kw-radius-lg: 0; --kw-radius-md: 0; }
  .ng-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .ng-reel > section > header { visibility: hidden; position: absolute; }
  .ng-reel > section > div { visibility: hidden; }
  .ng-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%); visibility: visible; }
  .ng-dialog { max-height: 85vh; width: min(420px,calc(100% - 28px)); overflow: auto; color: var(--ng-ink);
    background: var(--ng-panel); border: var(--ng-rule) solid var(--ng-line); padding: 24px; border-radius: 0; }
  .ng-dialog::backdrop { background: rgb(10 12 10 / .7); }
  .ng-dialog-head { display: flex; justify-content: space-between; align-items: start; gap: 12px; margin-bottom: 16px; }
  .ng-dialog-head h2 { line-height: 1.12; }
  .ng-dialog button { color: inherit; background: var(--ng-raised); border: 1px solid var(--ng-line); padding: 7px 12px; }
  .ng-toast { width: fit-content; max-width: calc(100% - 24px); margin: 0 auto 12px; font: 600 13px/1.45 var(--ng-font-body); }
  .ng-toast:not(:empty) { padding: 8px 14px; color: var(--ng-accent-ink); background: var(--ng-accent); }

  .ng-top { background: var(--ng-panel); border-bottom: var(--ng-rule) solid var(--ng-line); }
  .ng-ticker { height: 23px; contain: paint; color: #c7f544; background: #0b0b0a; font: 700 10px/23px var(--ng-font-mono); letter-spacing: .1em; }
  .ng-tape { width: max-content; display: flex; white-space: pre; animation: ng-news var(--ng-tempo) linear infinite; }
  .ng-tape > span { display: inline-block; }
  @keyframes ng-news { to { transform: translateX(-50%); } }
  .ng-rail, .ng-stage { width: min(calc(100% - 2 * var(--ng-gutter)),1480px); margin-inline: auto; }
  .ng-rail { display: flex; align-items: stretch; min-height: 59px; gap: 0; border-inline: var(--ng-rule) solid var(--ng-line); }
  .ng-rail > * + * { border-left: var(--ng-rule) solid var(--ng-line); }
  .ng-brand { display: flex; align-items: center; align-self: center; padding: 0 clamp(10px,1.5vw,27px); font: 950 clamp(27px,3.1vw,49px)/1 var(--ng-font-display); letter-spacing: -.085em; }
  .ng-brand span { align-self: start; margin: 4px 0 0 2px; font: 700 13px var(--ng-font-body); letter-spacing: 0; }
  .ng-rail .ng-routes { align-self: stretch; flex: 1; display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); align-items: stretch;
    border: 0; border-left: var(--ng-rule) solid var(--ng-line); }
  .ng-routes .kw-rg-dock-segment { min-width: 0; border: 0; border-radius: 0; color: var(--ng-ink);
    padding: 7px 4px; font: 700 clamp(12px,1.05vw,16px) var(--ng-font-body); }
  .ng-routes .kw-rg-dock-segment[aria-selected=true] { color: var(--ng-accent-ink); background: var(--ng-accent); }
  .ng-routes[data-variant=underline] .kw-rg-dock-segment-indicator { background: var(--ng-ink); border-radius: 0; transition-timing-function: var(--ng-ease); }
  .ng-radio { min-width: 104px; padding: 6px 12px; display: flex; align-items: center; justify-content: center; gap: 6px;
    border: 0; border-left: var(--ng-rule) solid var(--ng-line); color: var(--ng-ink); background: var(--ng-panel); font: 750 11px/1.1 var(--ng-font-mono); }
  .ng-radio i { font-size: 20px; font-style: normal; }
  .ng-radio[aria-pressed=true] { color: var(--ng-shop-ink); background: var(--ng-shop); }
  /* Keep the vermilion stock visible and give white lettering a 5.73:1 ink bed. */
  .ng-radio[aria-pressed=true] > *, .ng-shop .ng-mastline > span, .ng-book-row :is(small,h2,p) {
    color: var(--ng-shop-ink); background-color: #c4281b; }
  .ng-cart { display: flex; align-items: center; justify-content: center; gap: 2px; position: relative; padding: 0 9px; }
  .ng-cart button { border: 0; padding: 7px 0; background: transparent; color: var(--ng-ink); font: 800 13px var(--ng-font-body); text-transform: uppercase; }
  .ng-cart button::after { content: ""; position: absolute; inset: 0; cursor: pointer; }
  .ng-reel { width: 88px; height: 26px; pointer-events: none; }
  .ng-appearance { justify-content: center; padding: 4px 8px; }
  .ng-appearance button { border-width: var(--ng-rule); }
  .ng-stage { display: grid; grid-template-columns: minmax(0,2.2fr) minmax(0,1fr); grid-template-areas: "art shop" "art log";
    margin-block: clamp(16px,2.75vw,44px); border-top: var(--ng-rule) solid var(--ng-line); border-left: var(--ng-rule) solid var(--ng-line); }
  .ng-stage > * { border-right: var(--ng-rule) solid var(--ng-line); border-bottom: var(--ng-rule) solid var(--ng-line); }
  .ng-stage[data-layout=manifesto] { grid-template-columns: minmax(0,1fr) minmax(0,1fr); grid-template-areas: "art art" "log shop"; }
  .ng-stage[data-layout=compact] { grid-template-columns: minmax(0,.88fr) minmax(0,1.65fr); grid-template-areas: "shop art" "log art"; margin-block: 12px; }
  .ng-art { grid-area: art; display: grid; grid-template-columns: minmax(0,1.08fr) minmax(0,1fr); }
  .ng-plate { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; background-color: var(--ng-paper);
    border-right: var(--ng-rule) solid var(--ng-line); }
  .ng-plate svg { display: block; margin: auto; width: 100%; max-height: 520px; }
  .ng-plate figcaption { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; padding: 9px 13px;
    border-top: var(--ng-rule) solid var(--ng-line); color: var(--ng-ink); background-color: var(--ng-panel); font: 600 10px/1.4 var(--ng-font-mono); }
  .ng-manifesto { min-width: 0; display: flex; flex-direction: column; padding: clamp(16px,2vw,32px); background: var(--ng-accent); color: var(--ng-accent-ink); }
  .ng-mastline { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px; font: 750 10px/1.35 var(--ng-font-mono); letter-spacing: .045em; }
  .ng-manifesto h1 { margin: auto 0; padding-block: 24px; font: 900 var(--ng-hero-size)/.99 var(--ng-font-display);
    letter-spacing: -.063em; hyphens: auto; }
  .ng-manifesto p { padding-top: 12px; border-top: var(--ng-rule) solid currentColor; font-size: var(--ng-body-size); line-height: 1.38; max-width: 48ch; }
  .ng-shop { grid-area: shop; display: flex; flex-direction: column; justify-content: space-between; gap: 18px;
    padding: clamp(14px,1.65vw,25px); background-color: var(--ng-shop); color: var(--ng-shop-ink); }
  .ng-shop .ng-mastline { padding-bottom: 8px; border-bottom: var(--ng-rule) solid currentColor; }
  .ng-book-row { display: flex; align-items: center; gap: clamp(12px,1.25vw,22px); }
  .ng-book { flex: none; display: flex; flex-direction: column; justify-content: space-between; position: relative; width: clamp(60px,5.5vw,88px); aspect-ratio: .73;
    padding: 6px; border: var(--ng-rule) solid #141710; background-color: #dedac9; color: #181b13; transform: rotate(-7deg); box-shadow: 3px 3px #22251c;
    background-image: repeating-linear-gradient(138deg,transparent 0 9px,#1c2016 9px 11px,transparent 11px 15px); }
  .ng-book i { font: 950 26px/.9 var(--ng-font-display); font-style: normal; background: #dedac9; width: fit-content; }
  .ng-book b { font: 800 10px var(--ng-font-mono); padding: 2px; color: #11150e; background: #c7f544; }
  .ng-book-row small { font: 700 10px var(--ng-font-mono); } .ng-book-row h2 { margin: 5px 0; font: 850 clamp(25px,2.7vw,43px)/.95 var(--ng-font-display); letter-spacing: -.065em; }
  .ng-book-row p { font: 600 12px/1.3 var(--ng-font-mono); }
  .ng-shop button { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 6px; background: #fff9ef; color: #1a1b14;
    border: var(--ng-rule) solid var(--ng-line); padding: 9px 12px; box-shadow: 3px 3px var(--ng-line); font-weight: 750; }
  .ng-shop button:active { transform: translate(2px,2px); box-shadow: 1px 1px var(--ng-line); }
  .ng-log { grid-area: log; padding: clamp(14px,1.65vw,25px); background-color: var(--ng-panel); }
  .ng-log h2 { font: 900 clamp(20px,2vw,32px)/1 var(--ng-font-display); letter-spacing: -.05em; }
  .ng-filters { display: flex; flex-wrap: wrap; gap: 0; margin-block: 12px; }
  .ng-filters button { border: var(--ng-rule) solid var(--ng-line); background: var(--ng-raised); color: var(--ng-ink); padding: 5px 8px; font: 650 11px var(--ng-font-mono); }
  .ng-filters button + button { border-left: 0; } .ng-filters [aria-pressed=true] { background: var(--ng-accent); color: var(--ng-accent-ink); }
  .ng-log ul { list-style: none; padding: 0; }
  .ng-log li, .ng-subtotal { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 8px 0; border-top: var(--ng-rule) solid var(--ng-line); }
  .ng-log li span { color: var(--ng-muted); font: 600 10px var(--ng-font-mono); } .ng-log li b { text-align: right; font: 650 12px/1.3 var(--ng-font-mono); }
  .ng-subtotal { margin: 18px 0; border-bottom: var(--ng-rule) solid var(--ng-line); }
  .ng-bag-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .ng-surface :where(button,dialog,.kw-rg-dock-segments,.kw-rg-dock-segment-indicator) { border-radius: 0; }
  .ng-surface button:disabled { cursor: default; }
  @media (min-width: 1051px) { .ng-stage[data-layout=manifesto] .ng-art { grid-template-columns: minmax(0,.72fr) minmax(0,1.28fr); } }
  @media (max-width: 1100px) {
    .ng-rail { flex-wrap: wrap; } .ng-appearance { flex-basis: 100%; border-left: 0; border-top: var(--ng-rule) solid var(--ng-line); justify-content: end; }
    .ng-stage { grid-template-columns: minmax(0,1.9fr) minmax(0,1fr); } .ng-art { grid-template-columns: minmax(0,1fr); }
    .ng-plate { border-right: 0; } .ng-plate svg { max-height: 270px; }
    .ng-manifesto h1 { padding-block: 16px; } .ng-manifesto { border-top: var(--ng-rule) solid var(--ng-line); }
    .ng-stage[data-layout=manifesto] .ng-art { grid-template-columns: minmax(0,1fr) minmax(0,1fr); }
  }
  @media (max-width: 650px) {
    .ng-rail { display: grid; grid-template-columns: minmax(0,1fr) auto auto; }
    .ng-brand { grid-area: 1/1; padding: 8px; font-size: 25px; }
    .ng-rail .ng-routes { grid-area: 2/1/3/4; border-left: 0; border-top: var(--ng-rule) solid var(--ng-line); }
    .ng-radio { grid-area: 1/2; min-width: 72px; padding: 4px 6px; } .ng-cart { grid-area: 1/3; padding-inline: 6px; }
    .ng-appearance { grid-column: 1 / -1; } .ng-reel { width: 77px; }
    .ng-stage, .ng-stage[data-layout] { grid-template-columns: minmax(0,1fr); grid-template-areas: "art" "shop" "log"; }
    .ng-stage[data-layout=manifesto] { grid-template-areas: "art" "log" "shop"; }
    .ng-stage[data-layout=compact] { grid-template-areas: "shop" "art" "log"; }
    .ng-stage[data-layout=manifesto] .ng-art { grid-template-columns: minmax(0,1fr); }
    .ng-plate svg { max-height: 295px; } .ng-manifesto h1 { max-width: 16ch; } .ng-log li b { font-size: 13px; }
  }

}
@layer patch-eu {}
@layer locked-eu-guard {
  .ng-surface [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -2px; }
  .ng-surface[data-reduced-motion=true] *, .ng-surface[data-reduced-motion=true] *::before, .ng-surface[data-reduced-motion=true] *::after,
  html[data-reduced-motion=true] .ng-surface * { animation: none; transition: none; scroll-behavior: auto; }
  @media (prefers-reduced-motion: reduce) { .ng-surface *, .ng-surface *::before, .ng-surface *::after { animation: none; transition: none; scroll-behavior: auto; } }
}
`;
