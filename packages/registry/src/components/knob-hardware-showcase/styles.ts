import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { KNOB_THEME_CSS } from './knob-theme.js';

export const KNOB_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  html:has(.kb-surface), body:has(.kb-surface) { min-height: 100%; margin: 0; background-color: var(--kb-bg, #070708); }
}
${KNOB_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .kb-surface, .kb-surface *, .kb-surface *::before, .kb-surface *::after { box-sizing: border-box; }
  .kb-surface {
    --kw-bg: var(--kb-bg); --kw-surface: var(--kb-panel); --kw-surface-elevated: var(--kb-raised);
    --kw-ink: var(--kb-ink); --kw-ink-muted: var(--kb-muted); --kw-border: var(--kb-line);
    --kw-accent: var(--kb-accent); --kw-accent-ink: var(--kb-accent-ink);
    --kw-font-sans: var(--kb-font-body); --kw-font-mono: var(--kb-font-mono);
    display: flow-root; position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background: var(--kb-bg); color: var(--kb-ink); font: 400 var(--kb-body-size)/1.45 var(--kb-font-body);
    text-align: left; overflow-wrap: anywhere; -webkit-font-smoothing: antialiased;
  }
  .kb-surface :where(h1, h2, h3, p, ul) { margin: 0; }
  .kb-surface :where(button, input, select) { font: inherit; color: inherit; }
  .kb-surface button { cursor: pointer; }
  .kb-surface :where(button, a, input, select, [tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  .kb-skip { position: absolute; z-index: 5; inset: 4px auto auto 8px; transform: translateY(-160%); padding: 6px 10px;
    background: var(--kb-ink); color: var(--kb-bg); }
  .kb-skip:focus { transform: none; }

  .kb-top { position: relative; z-index: 2; }
  .kb-rail, .kb-stage { width: min(calc(100% - 2 * var(--kb-gutter)), 1400px); margin-inline: auto; }
  .kb-rail { min-height: 68px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 28px; }
  .kb-brand { display: grid; justify-items: start; gap: 4px; line-height: 1; white-space: nowrap; }
  .kb-brand strong { font: 650 24px/.89 var(--kb-font-body); letter-spacing: .14em; }
  .kb-brand small { color: var(--kb-muted); font: 500 10px/1 var(--kb-font-body); }
  .kb-nav { width: min(100%, 440px); margin-inline: auto; position: relative; }
  .kb-rail .kb-lines { width: 100%; display: grid; grid-template-columns: repeat(4, minmax(0,1fr));
    padding: 0; background: none; border: 0; border-radius: 0; gap: 0; }
  .kb-lines .kw-rg-dock-segment { display: block; min-width: 0; color: var(--kb-muted); padding: 8px 2px;
    border: 0; border-radius: 0; font: 500 13px/1.15 var(--kb-font-body); white-space: nowrap; }
  .kb-lines .kw-rg-dock-segment:hover, .kb-lines .kw-rg-dock-segment[aria-selected=true] { color: var(--kb-ink); background: none; }
  .kb-lines .kw-rg-dock-segment[aria-selected=true] { text-decoration: underline; text-underline-offset: 4px; }
  .kb-lines .kw-rg-dock-segment:nth-of-type(3) { padding-inline-end: 26px; }
  .kb-lines .kw-rg-dock-segment-indicator { display: none; }
  .kb-new { position: absolute; top: 50%; left: calc(62.5% + 13px); pointer-events: none; transform: translateY(-50%);
    color: var(--kb-lcd); background: #322116; border-radius: 2px; padding: 1px 3px;
    font: 700 9px/1.15 var(--kb-font-mono); }
  .kb-updates { display: flex; align-items: stretch; justify-content: end; gap: 7px; min-width: 0; }
  .kb-updates input, .kb-updates button { padding: 8px 12px; border: 1px solid var(--kb-line); border-radius: 999px;
    font: 600 12px/1.25 var(--kb-font-body); }
  .kb-updates input { width: clamp(142px, 15.2vw, 222px); min-width: 0; background: #eae8e3; color: #24231f; font-weight: 500; }
  .kb-updates input::placeholder { color: #56554d; opacity: 1; }
  .kb-updates button { background: var(--kb-raised); color: var(--kb-ink); white-space: nowrap; }
  .kb-updates button:hover { border-color: var(--kb-muted); }

  .kb-stage { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: var(--kb-gap);
    grid-template-areas: "rig rig" "hero hero" "purchase purchase" "specs specs" "appearance appearance"; padding-bottom: 30px; }
  .kb-stage > * { min-width: 0; }
  .kb-stage[data-layout=specs] { grid-template-areas: "specs specs" "rig hero" "rig purchase" "appearance appearance";
    grid-template-columns: minmax(0, 1.25fr) minmax(0, .75fr); padding-top: 20px; }
  .kb-stage[data-layout=compact] { grid-template-areas: "hero rig" "purchase rig" "specs specs" "appearance appearance";
    grid-template-columns: minmax(0, .76fr) minmax(0, 1.24fr); padding-top: 48px; }
  .kb-hero, .kb-purchase { position: relative; z-index: 1; width: min(100%, 938px); margin-inline: auto; }
  .kb-hero { grid-area: hero; display: grid; grid-template-columns: minmax(0,1fr) minmax(0,.69fr);
    align-items: end; gap: clamp(16px, 7vw, 118px); }
  .kb-hero h1 { max-width: 510px; font: 400 var(--kb-hero-size)/.99 var(--kb-font-serif); letter-spacing: -.008em; text-wrap: balance; }
  .kb-hero p { max-width: 32ch; color: var(--kb-muted); font-size: clamp(13px, 1.05vw, 16px); line-height: 1.5; }
  .kb-purchase { grid-area: purchase; display: flex; align-items: center; flex-wrap: wrap;
    gap: 12px clamp(12px, 1.85vw, 27px); padding-bottom: clamp(20px, 3vw, 44px); }
  .kb-purchase span { color: var(--kb-muted); font-size: 13px; }
  .kb-order, .kb-dialog .kb-save { border: 0; border-radius: 999px; padding: 13px 24px;
    background: var(--kb-accent); color: var(--kb-accent-ink); font: 650 14px/1.15 var(--kb-font-body);
    transition: translate var(--kb-tempo) var(--kb-ease); }
  .kb-order:hover, .kb-dialog .kb-save:hover { translate: 0 -1px; }
  .kb-stage[data-layout=specs] .kb-hero, .kb-stage[data-layout=compact] .kb-hero { grid-template-columns: 1fr; align-content: end; gap: 18px; }
  .kb-stage[data-layout=specs] .kb-purchase, .kb-stage[data-layout=compact] .kb-purchase { align-content: start; padding-bottom: 0; }
  .kb-stage[data-layout=specs] .kb-hero h1, .kb-stage[data-layout=compact] .kb-hero h1 { font-size: clamp(36px, 3.65vw, 61px); }

  .kb-rig { grid-area: rig; position: relative; z-index: 0; display: grid; justify-items: center; align-items: start; min-width: 0; }
  .kb-rig::before { content: ""; position: absolute; inset: -68px 2% -20px; pointer-events: none;
    background: radial-gradient(ellipse at 56% 44%, color-mix(in srgb, var(--kb-raised) 72%, transparent) 0%, transparent 69%); }
  .kb-pedestal { position: relative; width: min(72%, 800px); margin: -14px 0 53px min(7%, 92px);
    perspective: 1180px; perspective-origin: 54% 40%; }
  .kb-stage[data-layout=specs] .kb-pedestal, .kb-stage[data-layout=compact] .kb-pedestal { width: 90%; margin: 17px 0 32px; }
  .kb-chassis { position: relative; container-type: inline-size; padding: clamp(12px, 1.3vw, 20px) clamp(14px, 1.75vw, 26px) clamp(15px, 1.9vw, 30px);
    border: 1px solid #a19f92; border-radius: clamp(10px, 1.75vw, 24px); color: #f8f5e9; background-color: #484940;
    background-image: linear-gradient(113deg, #0008, transparent 19%, #fff2 79%, #f6ead659 95%, #c0c0b9 99%),
      repeating-linear-gradient(0deg, #13150f2b 0 .6px, #e5e7db1a 1px 1.35px, transparent 2px 3.1px),
      linear-gradient(156deg, #aaa99d, #555750 28%, #2a2a26 66%, #54574e 97%);
    box-shadow: inset 2px 1px 2px #f2eee28c, inset -3px -3px 2px #272822, inset 0 -5px 8px #11120c9e,
      -1px 2px 0 #999589, -2px 4px 0 #4f504a, -4px 7px 0 #696a61, -6px 11px 0 #474941,
      -8px 15px 0 #292b25, -10px 17px 0 #1a1b18, -15px 27px 25px #0009, -27px 40px 56px #000b;
    transform: rotateZ(-10deg) rotateY(-21deg) rotateX(21deg); transition: transform var(--kb-tempo) var(--kb-ease); }
  .kb-nameplate { display: flex; align-items: center; gap: 9px; margin: 0 0 8px; font: 600 10px/1 var(--kb-font-mono); letter-spacing: .16em; }
  .kb-nameplate i { width: 5px; height: 5px; border-radius: 50%; background: var(--kb-lcd); box-shadow: 0 0 9px var(--kb-lcd); }
  .kb-keys { display: grid; grid-template-columns: repeat(8, minmax(0,1fr)); padding: clamp(3px, .75cqw, 7px);
    gap: clamp(4px, 1.15cqw, 9px); border-radius: 10px; background: #191a17;
    box-shadow: inset 0 3px 7px #080907, 0 1px 0 #b9b6a98c; }
  .kb-keys button { --cap: var(--kb-key); --bevel: color-mix(in srgb, var(--cap) 53%, #292821);
    position: relative; isolation: isolate; display: grid; place-items: center; min-width: 0; aspect-ratio: 1.22;
    padding: 1px; color: #24241e; font: 700 clamp(8px, 1.55cqw, 13px)/1 var(--kb-font-mono);
    background-color: var(--cap); background-image: linear-gradient(146deg, #fff8, transparent 34%, #29262048 83%, #1113);
    border: 1px solid var(--bevel); border-radius: clamp(4px, 1.15cqw, 11px);
    box-shadow: inset 0 1px 1px #fff8, inset -1px -2px 3px #1919117a, 0 3px 0 var(--bevel), 0 6px 5px #000b;
    transition: transform var(--kb-tempo) var(--kb-ease), box-shadow var(--kb-tempo) var(--kb-ease); }
  .kb-keys button::before { content: ""; position: absolute; z-index: -1; inset: 6% 6% 11%; border-radius: 20%;
    background-color: var(--cap); background-image: radial-gradient(ellipse at 56% 44%, #16151229 8%, #fff0 66%, #fff3),
      repeating-linear-gradient(99deg, #2c2b2110 0 .3px, #fff0 .6px 2.5px);
    box-shadow: inset 0 1px 2px #2b2a263b, inset 1px -2px 3px #fff5, 0 1px 2px #2422194a; }
  .kb-keys button[data-rust=true] { --cap: var(--kb-rust); color: #fff3e9;
    background-image: linear-gradient(141deg, #ffd4a86b, transparent 46%, #401309bd 88%); }
  .kb-keys button:active { transform: translateY(3px); box-shadow: inset 0 1px 1px #fff6, 0 1px 1px #10100c; }
  .kb-keys .kb-wide { grid-column: span 2; aspect-ratio: auto; }
  .kb-console { display: flex; align-items: center; justify-content: space-between; gap: 12px;
    margin-top: clamp(10px, 2.05cqw, 19px); }
  .kb-lcd { width: 68%; min-width: 0; padding: clamp(4px, 1.2cqw, 12px) clamp(5px, 2cqw, 16px);
    border: clamp(2px, .6cqw, 5px) solid #131410; border-radius: clamp(7px, 1.6cqw, 13px);
    --kw-ink: #241403; color: var(--kw-ink); background-color: var(--kb-lcd);
    background-image: radial-gradient(ellipse at 5% 52%, #ffe6b9 4%, transparent 70%),
      repeating-linear-gradient(0deg, #7a461014 0 1px, transparent 1px 3px), linear-gradient(100deg, transparent 42%, #fa8a13 100%);
    box-shadow: inset 0 2px 8px #8b4b18a6, 0 0 1px 2px #b9a482a8, 0 0 18px #ffad5059; }
  .kb-lcd-mode, .kb-readings, .kb-reading { display: flex; align-items: center; gap: 4px; }
  .kb-lcd-mode, .kb-readings { justify-content: space-between; }
  .kb-lcd-mode { padding-bottom: 3px; border-bottom: 1px solid #89591a77; font: 700 clamp(8px, 1.4cqw, 12px)/1.2 var(--kb-font-mono); }
  .kb-readings { padding-top: 2px; }
  .kb-reading small { font: 700 clamp(8px, 1.5cqw, 11px)/1 var(--kb-font-mono); }
  .kb-reel { position: relative; display: inline-block; flex: none; width: 34px; height: 21px;
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .kb-reading:first-child .kb-reel { width: 43px; }
  .kb-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .kb-reel > section > header { display: none !important; }
  .kb-reel > section > div { display: contents !important; }
  .kb-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%);
    font-size: clamp(11px, 2.2cqw, 17px) !important; }
  .kb-dials { display: flex; flex: 1; justify-content: space-evenly; gap: clamp(6px, 1.65cqw, 13px); }
  .kb-dial-unit { flex: 0 1 auto; }
  .kb-dial { position: relative; display: block; width: clamp(27px, 10.5cqw, 76px); aspect-ratio: 1; padding: 0; border-radius: 50%;
    border: 1px solid #949184; background-color: #494940;
    background-image: repeating-conic-gradient(#22231f 0deg 1.5deg, #8f8e80 2.2deg, #42433b 3deg, #24251d 4deg);
    box-shadow: inset 0 2px 1px #d4d1be, -1px 3px 0 #34352d, -2px 6px 0 #151611, -3px 8px 6px #070805; }
  .kb-dial i { display: block; position: absolute; inset: 8%; border: 1px solid #8c8b7d; border-radius: 50%;
    background: radial-gradient(ellipse at 32% 28%, #a8a89a 0%, #53554d 55%, #22231e 98%);
    box-shadow: inset 0 1px 1px #e6e4d2a6, 0 0 0 1px #0009;
    transition: transform var(--kb-tempo) var(--kb-ease); }
  .kb-dial i::before { content: ""; display: block; width: 2px; height: 28%; margin: 8% auto; border-radius: 2px;
    background: #f5e8ca; box-shadow: 0 0 2px #fbdfae; }

  .kb-specs { grid-area: specs; padding-top: clamp(16px, 2.1vw, 30px); border-top: 1px solid var(--kb-line); }
  .kb-spec-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .kb-spec-head h2 { font: 400 clamp(26px, 2.6vw, 37px)/1.12 var(--kb-font-serif); }
  .kb-filters { display: flex; flex-wrap: wrap; gap: 6px; }
  .kb-filters button { background: var(--kb-panel); color: var(--kb-ink); border: 1px solid var(--kb-line); border-radius: 999px;
    padding: 6px 12px; font: 600 12px/1.15 var(--kb-font-body); }
  .kb-filters [aria-pressed=true] { background: var(--kb-accent); color: var(--kb-accent-ink); }
  .kb-cards { list-style: none; padding: 0; display: grid; gap: var(--kb-gap); grid-template-columns: repeat(4,minmax(0,1fr)); margin-top: 18px; }
  .kb-cards li { min-width: 0; padding: clamp(12px, 1.5vw, 22px); background: var(--kb-panel); border: 1px solid var(--kb-line); border-radius: 12px; }
  .kb-card-id { display: flex; align-items: start; justify-content: space-between; gap: 6px; color: var(--kb-muted);
    font: 600 10px/1.2 var(--kb-font-mono); letter-spacing: .09em; }
  .kb-card-id svg { width: 48px; height: 39px; color: var(--kb-ink); }
  .kb-cards h3 { margin: 8px 0 5px; font-size: 17px; }
  .kb-cards strong { font: 650 11px var(--kb-font-mono); }
  .kb-cards p { margin-top: 9px; font-size: 13px; color: var(--kb-muted); }

  .kb-appearance, .kb-swatches, .kb-layouts { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
  .kb-appearance { grid-area: appearance; justify-content: end; }
  .kb-appearance button { background: var(--kb-panel); color: var(--kb-ink); border: 1px solid var(--kb-line); border-radius: 999px;
    font: 600 11px/1.15 var(--kb-font-body); }
  .kb-swatches button, .kb-theme { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; }
  .kb-swatches i { width: 10px; height: 10px; border-radius: 50%; }
  .kb-swatches [aria-pressed=true] { outline: 1px solid var(--kb-ink); outline-offset: -3px; }
  .kb-theme svg { width: 14px; height: 14px; }
  .kb-layouts button { padding: 6px 10px; }
  .kb-layouts [aria-pressed=true] { color: var(--kb-bg); background: var(--kb-ink); }
  .kb-dialog { max-height: 85vh; width: min(420px, calc(100% - 28px)); overflow: auto; color: var(--kb-ink);
    background: var(--kb-panel); border: 1px solid var(--kb-line); padding: 24px; border-radius: 14px; }
  .kb-dialog::backdrop { background: rgb(5 5 5 / .76); }
  .kb-dialog-head { display: flex; justify-content: space-between; align-items: start; gap: 12px; margin-bottom: 16px; }
  .kb-dialog-head h2 { font: 400 31px/1.1 var(--kb-font-serif); }
  .kb-dialog-head button, .kb-order-detail select { color: inherit; background: var(--kb-raised); border: 1px solid var(--kb-line);
    border-radius: 999px; padding: 6px 12px; }
  .kb-dialog .kb-save { margin-top: 17px; }
  .kb-order-detail { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 18px;
    padding-block: 14px; border-block: 1px solid var(--kb-line); }
  .kb-toast:not(:empty) { position: fixed; z-index: 3; bottom: 18px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px);
    padding: 8px 14px; border-radius: 999px; color: var(--kb-accent-ink); background: var(--kb-accent); font-size: 13px; }

  @media (max-width: 940px) {
    .kb-rail { gap: 13px; }
    .kb-pedestal { width: 80%; margin-block: 6px 43px; }
    .kb-hero { gap: 24px; }
    .kb-cards { grid-template-columns: repeat(2, minmax(0,1fr)); }
  }
  @media (max-width: 680px) {
    .kb-rail { grid-template-columns: minmax(0,1fr) auto; gap: 10px 8px; padding-top: 14px; }
    .kb-nav { grid-column: 1 / -1; grid-row: 2; }
    .kb-updates { grid-column: 2; grid-row: 1; }
    .kb-updates input { width: min(35vw, 140px); }
    .kb-updates input, .kb-updates button { padding: 7px 9px; }
    .kb-brand strong { font-size: 19px; }
    .kb-stage, .kb-stage[data-layout] { grid-template-columns: minmax(0,1fr);
      grid-template-areas: "rig" "hero" "purchase" "specs" "appearance"; padding-top: 12px; }
    .kb-stage[data-layout=specs] { grid-template-areas: "specs" "rig" "hero" "purchase" "appearance"; }
    .kb-stage[data-layout=compact] { grid-template-areas: "hero" "purchase" "rig" "specs" "appearance"; }
    .kb-pedestal { width: min(91%, 520px); margin: 9px 0 28px; }
    .kb-stage[data-layout=specs] .kb-pedestal, .kb-stage[data-layout=compact] .kb-pedestal { margin-bottom: 15px; }
    .kb-hero { grid-template-columns: minmax(0,1fr); gap: 12px; }
    .kb-hero h1 { max-width: 14ch; line-height: 1.02; }
    .kb-hero p { max-width: 42ch; }
    .kb-purchase { padding-block: 4px 20px; gap: 10px 14px; }
    .kb-card-id { flex-wrap: wrap; }
  }
  @media (max-width: 360px) {
    .kb-rail { grid-template-columns: minmax(0,1fr); }
    .kb-updates { grid-column: 1; grid-row: 3; justify-content: start; }
    .kb-updates input { flex: 1; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .kb-surface [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -2px; }
  .kb-surface[data-reduced-motion=true] *, .kb-surface[data-reduced-motion=true] *::before, .kb-surface[data-reduced-motion=true] *::after,
  html[data-reduced-motion=true] .kb-surface * { animation: none; transition: none; scroll-behavior: auto; }
  @media (prefers-reduced-motion: reduce) { .kb-surface *, .kb-surface *::before, .kb-surface *::after { animation: none; transition: none; scroll-behavior: auto; } }
}
`;
