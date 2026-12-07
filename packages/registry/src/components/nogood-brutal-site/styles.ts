import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { NOGOOD_THEME_CSS } from './nogood-theme.js';

export const NOGOOD_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  html:has(.ng-surface), body:has(.ng-surface) { min-height: 100%; margin: 0; background-color: var(--ng-bg, #c7f544); }
}
${NOGOOD_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .ng-surface, .ng-surface *, .ng-surface *::before, .ng-surface *::after { box-sizing: border-box; }
  .ng-surface {
    --kw-bg: var(--ng-bg); --kw-surface: var(--ng-panel); --kw-surface-elevated: var(--ng-raised);
    --kw-ink: var(--ng-ink); --kw-ink-muted: var(--ng-muted); --kw-border: var(--ng-line);
    --kw-accent: var(--ng-accent); --kw-accent-ink: var(--ng-accent-ink);
    --kw-font-sans: var(--ng-font-body); --kw-font-mono: var(--ng-font-mono);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background: var(--ng-bg); color: var(--ng-ink); font: 400 var(--ng-body-size)/1.48 var(--ng-font-body);
    text-align: left; overflow-wrap: anywhere; -webkit-font-smoothing: antialiased;
  }
  .ng-surface :where(h1, h2, p, figure, ul) { margin: 0; }
  .ng-surface button { color: inherit; font: inherit; cursor: pointer; }
  .ng-surface button:disabled { cursor: default; }
  .ng-surface :where(button, a, [tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  .ng-skip { position: absolute; z-index: 5; inset: 4px auto auto 8px; transform: translateY(-160%); padding: 6px 10px;
    background: var(--ng-ink); color: var(--ng-bg); }
  .ng-skip:focus { transform: none; }

  .ng-top { border-bottom: var(--ng-rule) solid var(--ng-line); background: var(--ng-panel); }
  .ng-ticker { height: 24px; contain: paint; color: #f9f9f2; background: #0b0b0a;
    font: 650 11px/24px var(--ng-font-mono); letter-spacing: .035em; }
  .ng-tape { width: max-content; display: flex; white-space: nowrap; animation: ng-news var(--ng-tempo) linear infinite; }
  .ng-tape > span { flex: none; padding-inline: 3px 34px; }
  .ng-tape b { color: var(--ng-accent); text-decoration: underline; text-underline-offset: 2px; }
  @keyframes ng-news { to { transform: translateX(-50%); } }

  .ng-rail { display: grid; min-height: 52px; grid-template-columns: auto minmax(0,1fr) auto auto; align-items: stretch; }
  .ng-rail > * + * { border-left: var(--ng-rule) solid var(--ng-line); }
  .ng-brand { display: grid; place-items: center; padding: 9px 13px; }
  .ng-brand strong { padding: 5px 7px; color: #fff; background: #0b0b0a; font: 700 15px/1 var(--ng-font-mono);
    letter-spacing: .06em; transform: rotate(-5deg); }
  .ng-rail .ng-routes { display: flex; justify-content: flex-start; align-items: center; gap: clamp(7px, .95vw, 15px); padding: 0 13px;
    border: 0; border-left: var(--ng-rule) solid var(--ng-line); border-radius: 0; background: transparent; }
  .ng-routes .kw-rg-dock-segment { flex: none; padding: 7px 2px; min-width: 0; color: var(--ng-ink); background: transparent;
    border: 0; border-radius: 0; font: 500 14px/1.15 var(--ng-font-body); white-space: nowrap; text-decoration: underline; text-underline-offset: 3px; }
  .ng-routes .kw-rg-dock-segment:hover, .ng-routes .kw-rg-dock-segment[aria-selected=true] { color: var(--ng-ink); background: none; }
  .ng-routes .kw-rg-dock-segment[aria-selected=true] { font-weight: 700; }
  .ng-routes .kw-rg-dock-segment-indicator { display: none; }
  .ng-radio-cell { display: grid; place-items: center; padding: 0 15px; }
  .ng-surface .ng-radio { display: flex; align-items: center; justify-content: center; gap: 7px; min-width: 126px; padding: 4px 9px;
    color: var(--ng-ink); background: transparent; border: var(--ng-rule) solid currentColor; border-radius: 999px;
    font: 700 11px/1.15 var(--ng-font-mono); white-space: nowrap;
    transition: background-color 140ms var(--ng-ease), color 140ms var(--ng-ease); }
  .ng-radio i { font-size: 13px; font-style: normal; }
  .ng-radio[aria-pressed=true] { color: var(--ng-shop-ink); background: var(--ng-shop); border-color: var(--ng-shop); }
  .ng-cart { display: flex; align-items: center; justify-content: center; gap: 4px; position: relative; padding: 0 13px; }
  .ng-cart button { border: 0; padding: 6px 0; background: transparent; font: 700 13px/1 var(--ng-font-mono); text-transform: uppercase; }
  .ng-cart button::after { content: ""; position: absolute; inset: 0; cursor: pointer; }
  .ng-cart:hover, .ng-cart:focus-within { background: var(--ng-raised); }
  .ng-reel { position: relative; flex: none; width: 72px; height: 24px; pointer-events: none;
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .ng-reel > section { position: absolute; inset: 0; }
  .ng-reel > section > header { display: none !important; }
  .ng-reel > section > div { display: contents !important; }
  .ng-reel .kw-egr-readout { position: absolute; top: 50%; left: 0; transform: translateY(-50%); font-size: 15px !important; }

  .ng-stage { display: grid; grid-template-columns: minmax(0,4fr) minmax(245px,1fr); grid-template-rows: auto auto 1fr auto;
    grid-template-areas: "art now" "art shop" "art log" "appearance appearance"; min-height: calc(100vh - 77px); }
  .ng-stage > * { min-width: 0; border-bottom: var(--ng-rule) solid var(--ng-line); }
  .ng-stage[data-layout=manifesto] { grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-rows: auto auto 1fr auto;
    grid-template-areas: "art art" "now shop" "log log" "appearance appearance"; }
  .ng-stage[data-layout=compact] { grid-template-columns: minmax(245px, 1fr) minmax(0,2.65fr);
    grid-template-areas: "now art" "shop art" "log art" "appearance appearance"; }
  .ng-art { grid-area: art; display: grid; grid-template-columns: minmax(0,1.63fr) minmax(0,1fr); border-right: var(--ng-rule) solid var(--ng-line); }
  .ng-stage[data-layout=manifesto] .ng-art { grid-template-columns: minmax(0,.8fr) minmax(0,1.2fr); border-right: 0; }
  .ng-stage[data-layout=compact] .ng-art { grid-template-columns: minmax(0,1.22fr) minmax(0,1fr);
    border-right: 0; border-left: var(--ng-rule) solid var(--ng-line); }
  .ng-stage[data-layout=compact] .ng-plate svg { max-height: 570px; }
  .ng-plate { min-width: 0; display: flex; flex-direction: column; padding: var(--ng-gutter);
    gap: var(--ng-gutter); border-right: var(--ng-rule) solid var(--ng-line); }
  .ng-plate svg { display: block; width: 100%; height: auto; background: var(--ng-paper); }
  .ng-radio-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;
    font: 650 11px/1.2 var(--ng-font-mono); }
  .ng-radio-bar button, .ng-shop-card button, .ng-dialog button { border: var(--ng-rule) solid var(--ng-line); border-radius: 0;
    background: var(--ng-raised); color: var(--ng-ink); padding: 6px 9px; font: 700 11px/1.2 var(--ng-font-mono); }
  .ng-radio-bar button:hover { background: var(--ng-accent); color: var(--ng-accent-ink); }
  .ng-manifesto { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: clamp(28px, 4vw, 60px);
    padding: var(--ng-gutter) var(--ng-gutter) calc(2 * var(--ng-gutter)); }
  .ng-manifesto h1 { font: 585 var(--ng-hero-size)/1.055 var(--ng-font-display);
    letter-spacing: 0; max-width: 19ch; text-wrap: balance; }
  .ng-manifesto p { font-size: clamp(16px, 1.36vw, 20px); line-height: 1.51; max-width: 39ch; }
  .ng-now, .ng-shop, .ng-log { padding: var(--ng-gutter); }
  .ng-now { grid-area: now; }
  .ng-now h2, .ng-shop-label, .ng-log h2 { font: 700 13px/1.15 var(--ng-font-mono); }
  .ng-now p { margin-top: 9px; font-size: 15px; line-height: 1.48; max-width: 32ch; }
  .ng-shop { grid-area: shop; }
  .ng-shop-label { margin-bottom: 9px; }
  .ng-shop-card { display: flex; justify-content: space-between; align-items: end; gap: 11px; flex-wrap: wrap;
    position: relative; isolation: isolate; min-height: 126px; padding: 13px;
    background: var(--ng-shop); color: var(--ng-shop-ink); border: var(--ng-rule) solid var(--ng-line); }
  .ng-book-mark { position: absolute; z-index: -1; top: 7px; right: 8px; width: 89px; height: 74px; opacity: .2; }
  .ng-shop-card small { font: 700 10px/1.3 var(--ng-font-mono); letter-spacing: .08em; }
  .ng-shop-card h2 { margin-top: 3px; font: 720 clamp(17px, 1.55vw, 24px)/1.12 var(--ng-font-display); }
  .ng-shop-card button { margin-left: auto; background: #f8f4e9; color: #141411; white-space: nowrap; }

  .ng-log { grid-area: log; background-color: var(--ng-panel); }
  .ng-filters { display: flex; flex-wrap: wrap; margin-block: 11px; }
  .ng-filters button { border: var(--ng-rule) solid var(--ng-line); background: transparent; color: var(--ng-ink);
    padding: 5px 8px; font: 650 11px/1.15 var(--ng-font-mono); }
  .ng-filters button + button { border-left: 0; }
  .ng-filters [aria-pressed=true] { color: var(--ng-bg); background: var(--ng-ink); }
  .ng-log ul { list-style: none; padding: 0; }
  .ng-log li, .ng-subtotal { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 8px 0;
    border-top: var(--ng-rule) solid var(--ng-line); }
  .ng-log li span { color: var(--ng-muted); font: 650 11px/1.25 var(--ng-font-mono); }
  .ng-log li b { text-align: right; font: 650 11px/1.25 var(--ng-font-mono); }

  .ng-appearance, .ng-swatches, .ng-layouts { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
  .ng-appearance { grid-area: appearance; justify-content: end; padding: 8px var(--ng-gutter); }
  .ng-appearance button { background: var(--ng-panel); color: var(--ng-ink); border: var(--ng-rule) solid var(--ng-line);
    border-radius: 0; font: 650 11px/1.15 var(--ng-font-mono); }
  .ng-swatches button, .ng-theme { display: grid; place-items: center; width: 26px; height: 27px; padding: 0; }
  .ng-swatches i { width: 10px; height: 10px; border: var(--ng-rule) solid var(--ng-line); }
  .ng-swatches [aria-pressed=true] { outline: 1px solid var(--ng-ink); outline-offset: -3px; }
  .ng-theme svg { width: 14px; height: 14px; }
  .ng-layouts button { padding: 6px 9px; }
  .ng-layouts [aria-pressed=true] { color: var(--ng-bg); background: var(--ng-ink); }
  .ng-dialog { max-height: 85vh; width: min(420px, calc(100% - 28px)); overflow: auto; color: var(--ng-ink);
    background: var(--ng-panel); border: var(--ng-rule) solid var(--ng-line); padding: 24px; border-radius: 0; }
  .ng-dialog::backdrop { background: rgb(10 12 10 / .7); }
  .ng-dialog-head { display: flex; justify-content: space-between; align-items: start; gap: 12px; margin-bottom: 16px; }
  .ng-dialog-head h2 { font: 650 25px/1.12 var(--ng-font-display); }
  .ng-subtotal { margin: 18px 0; border-bottom: var(--ng-rule) solid var(--ng-line); }
  .ng-bag-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .ng-toast:not(:empty) { position: fixed; z-index: 3; right: var(--ng-gutter); bottom: var(--ng-gutter);
    max-width: calc(100% - 2 * var(--ng-gutter)); padding: 8px 12px; color: var(--ng-bg); background: var(--ng-ink);
    font: 650 12px/1.3 var(--ng-font-mono); }
  @media (max-width: 1020px) {
    .ng-stage { grid-template-columns: repeat(2, minmax(0,1fr));
      grid-template-areas: "art art" "now shop" "log log" "appearance appearance"; }
    .ng-art { grid-template-columns: minmax(0,1.14fr) minmax(0,1fr); border-right: 0; }
    .ng-now { border-right: var(--ng-rule) solid var(--ng-line); }
    .ng-rail .ng-routes { gap: 8px; }
    .ng-cart, .ng-radio-cell { padding-inline: 10px; }
    .ng-stage[data-layout=compact] .ng-art { grid-template-columns: minmax(0,1fr); }
    .ng-stage[data-layout=compact] .ng-plate { border-right: 0; border-bottom: var(--ng-rule) solid var(--ng-line); }
  }
  @media (max-width: 680px) {
    .ng-rail { grid-template-columns: minmax(0,1fr) auto auto; min-height: 0; }
    .ng-brand { justify-items: start; padding: 10px; }
    .ng-rail .ng-routes { grid-area: 2 / 1 / 3 / -1; justify-content: space-between; border-left: 0;
      border-top: var(--ng-rule) solid var(--ng-line); padding: 3px 10px; }
    .ng-surface .ng-radio { min-width: 0; padding-inline: 7px; }
    .ng-cart { padding-inline: 7px; }
    .ng-reel { width: 59px; }
    .ng-stage, .ng-stage[data-layout] { grid-template-columns: minmax(0,1fr); grid-template-rows: auto auto auto 1fr auto;
      grid-template-areas: "art" "now" "shop" "log" "appearance"; }
    .ng-stage[data-layout=manifesto] { grid-template-areas: "art" "log" "now" "shop" "appearance"; }
    .ng-stage[data-layout=compact] { grid-template-areas: "shop" "art" "now" "log" "appearance"; }
    .ng-stage[data-layout] .ng-art { grid-template-columns: minmax(0,1fr); border-inline: 0; }
    .ng-now, .ng-plate { border-right: 0; }
    .ng-plate { border-bottom: var(--ng-rule) solid var(--ng-line); }
    .ng-manifesto { gap: 20px; padding: 13px var(--ng-gutter) 20px; }
    .ng-manifesto h1 { font-size: clamp(32px, 8.8vw, 42px); }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .ng-surface [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -2px; }
  .ng-surface[data-reduced-motion=true] *, .ng-surface[data-reduced-motion=true] *::before, .ng-surface[data-reduced-motion=true] *::after,
  html[data-reduced-motion=true] .ng-surface * { animation: none; transition: none; scroll-behavior: auto; }
  @media (prefers-reduced-motion: reduce) {
    .ng-surface *, .ng-surface *::before, .ng-surface *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
