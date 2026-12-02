import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { KNOB_THEME_CSS } from './knob-theme.js';

export const KNOB_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.kb-surface) { margin: 0; } }
${KNOB_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .kb-surface, .kb-surface *, .kb-surface *::before, .kb-surface *::after { box-sizing: border-box; }
  .kb-surface {
    --kw-bg: var(--kb-bg); --kw-surface: var(--kb-panel); --kw-surface-elevated: var(--kb-raised);
    --kw-ink: var(--kb-ink); --kw-ink-muted: var(--kb-muted); --kw-border: var(--kb-line);
    --kw-accent: var(--kb-accent); --kw-accent-ink: var(--kb-accent-ink);
    --kw-font-sans: var(--kb-font-body); --kw-font-mono: var(--kb-font-mono);
    --kw-dock-active-ink: var(--kb-ink); --kw-dock-ink-muted: var(--kb-muted);
    display: flow-root; position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background: var(--kb-bg); color: var(--kb-ink); font: 400 var(--kb-body-size)/1.45 var(--kb-font-body);
    text-align: left; overflow-wrap: anywhere; -webkit-font-smoothing: antialiased;
  }
  .kb-surface :where(h1,h2,h3,p,figure,ul,ol,dl,dd) { margin: 0; }
  .kb-surface :where(button,input,select,textarea) { font: inherit; color: inherit; }
  .kb-surface button { cursor: pointer; }
  .kb-surface :where(button,a,input,select,textarea,[tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .kb-skip { position: absolute; z-index: 5; inset: 4px auto auto 8px; transform: translateY(-160%); padding: 6px 10px;
    background: var(--kb-ink); color: var(--kb-bg); }
  .kb-skip:focus { transform: none; }
  .kb-appearance, .kb-swatches, .kb-layouts { display: flex; align-items: center; flex-wrap: wrap; }
  .kb-appearance { gap: 6px; }
  .kb-appearance button { background-color: var(--kb-panel); color: var(--kb-ink); border: 1px solid var(--kb-line); padding: 0;
    border-radius: 4px; font: 600 11px/1.2 var(--kb-font-mono); }
  .kb-swatches button, .kb-theme { display: grid; place-items: center; width: 25px; height: 27px; }
  .kb-swatches { gap: 2px; }
  .kb-swatches i { width: 10px; height: 10px; border-radius: 50%; border: 1px solid var(--kb-line); }
  .kb-swatches button[aria-pressed=true] { outline: 1px solid var(--kb-ink); outline-offset: -3px; }
  .kb-theme svg { width: 15px; height: 15px; }
  .kb-layouts { gap: 1px; }
  .kb-layouts button { padding: 6px; }
  .kb-layouts [aria-pressed=true] { color: var(--kb-bg); background: var(--kb-ink); }
  .kb-stage > * { min-width: 0; }
  .kb-reel { position: relative; display: inline-block; flex: none; --kw-bg: transparent; --kw-surface: transparent;
    --kw-border: transparent; --kw-shadow-sm: none; --kw-radius-lg: 0; --kw-radius-md: 0; }
  .kb-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .kb-reel > section > header { visibility: hidden; position: absolute; }
  .kb-reel > section > div { visibility: hidden; }
  .kb-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%); visibility: visible; }
  .kb-dialog { max-height: 85vh; width: min(420px,calc(100% - 28px)); overflow: auto; color: var(--kb-ink);
    background: var(--kb-panel); border: 1px solid var(--kb-line); padding: 24px; border-radius: 10px; }
  .kb-dialog::backdrop { background: rgb(10 12 10 / .7); }
  .kb-dialog-head { display: flex; justify-content: space-between; align-items: start; gap: 12px; margin-bottom: 16px; }
  .kb-dialog-head h2 { line-height: 1.12; }
  .kb-dialog button { color: inherit; background: var(--kb-raised); border: 1px solid var(--kb-line); padding: 7px 12px; }
  .kb-toast { width: fit-content; max-width: calc(100% - 24px); margin: 0 auto 12px; font: 600 13px/1.45 var(--kb-font-body); }
  .kb-toast:not(:empty) { padding: 8px 14px; color: var(--kb-accent-ink); background: var(--kb-accent); }

  .kb-top { background: var(--kb-panel); border-bottom: 1px solid var(--kb-line); }
  .kb-rail, .kb-stage { width: min(calc(100% - 2 * var(--kb-gutter)), 1400px); margin-inline: auto; }
  .kb-rail { min-height: 68px; display: flex; align-items: center; gap: clamp(12px,2.3vw,40px); }
  .kb-brand { display: flex; align-items: center; gap: 9px; white-space: nowrap; }
  .kb-brand strong { font: 900 30px/.9 var(--kb-font-body); letter-spacing: -.13em; }
  .kb-brand strong span { color: var(--kb-muted); }
  .kb-brand small, .kb-price span { font: 500 10px/1.15 var(--kb-font-mono); color: var(--kb-muted); }
  .kb-rail .kb-lines { border: 0; font: 600 13px var(--kb-font-body); }
  .kb-lines .kw-rg-dock-segment { padding: 10px clamp(8px,1.05vw,18px); color: var(--kb-muted); }
  .kb-lines .kw-rg-dock-segment[aria-selected=true] { color: var(--kb-ink); }
  .kb-appearance { margin-inline-start: auto; }
  .kb-order, .kb-dialog .kb-save { border: 1px solid #525b00; border-radius: 4px; padding: 10px 15px; background: #d4e600;
    color: #0b0b09; font: 750 13px/1.15 var(--kb-font-body); white-space: nowrap; }
  .kb-order span { padding-left: 12px; }
  .kb-stage { display: grid; gap: var(--kb-gap); grid-template-columns: minmax(0,.83fr) minmax(0,1.17fr);
    grid-template-areas: "hero rig" "specs specs"; padding-block: clamp(26px,4.5vw,74px) 32px; }
  .kb-stage[data-layout=specs] { grid-template-areas: "specs specs" "rig hero"; grid-template-columns: minmax(0,1.2fr) minmax(0,.8fr); padding-top: 28px; }
  .kb-stage[data-layout=compact] { grid-template-areas: "rig hero" "specs specs"; grid-template-columns: minmax(0,1fr) minmax(0,1fr); padding-top: 20px; gap: 14px; }
  .kb-hero { grid-area: hero; display: flex; flex-direction: column; justify-content: center; align-items: start; padding: clamp(12px,2vw,36px) 0; }
  .kb-model, .kb-figure-label, .kb-figure-foot, .kb-card-id { font: 650 11px/1.3 var(--kb-font-mono); }
  .kb-model { display: flex; align-items: center; gap: 10px; letter-spacing: .1em; }
  .kb-model i { width: 28px; height: 3px; background: var(--kb-accent); border: 1px solid var(--kb-line); }
  .kb-hero h1 { margin: 18px 0; max-width: 13.2ch; font: 500 var(--kb-hero-size)/.99 var(--kb-font-serif); letter-spacing: -.06em; text-wrap: balance; }
  .kb-hero p { max-width: 44ch; color: var(--kb-muted); }
  .kb-price { display: flex; align-items: baseline; gap: 10px; margin-top: 22px; }
  .kb-price b { font: 600 24px/1 var(--kb-font-mono); letter-spacing: -.07em; }
  .kb-rig { grid-area: rig; align-self: stretch; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;
    padding: clamp(12px,1.8vw,30px); background-color: var(--kb-panel); border: 1px solid var(--kb-line); border-radius: 10px;
    background-image: radial-gradient(circle, color-mix(in srgb,var(--kb-muted) 20%, transparent) .7px,transparent .9px);
    background-size: 7px 7px; }
  .kb-figure-label, .kb-figure-foot { display: flex; justify-content: space-between; gap: 6px; color: var(--kb-muted); letter-spacing: .06em; }
  .kb-figure-label span, .kb-figure-foot span { padding: 2px 4px; background: var(--kb-panel); }
  .kb-pedestal { perspective: 980px; display: grid; align-items: center; padding: clamp(12px,3vw,46px) 5%; }
  .kb-chassis { background-color: #aaa99e; background-image: linear-gradient(145deg,#e8e3d5 0%,#bdbdb1 41%,#918f85 84%,#b4b3a7);
    color: #20221c; border: 1px solid #d7d4c6; border-radius: 12px; padding: clamp(9px,1.3vw,22px);
    transform: rotateX(12deg) rotateZ(-3deg); transition: transform var(--kb-tempo) var(--kb-ease);
    box-shadow: 0 2px 0 #a5a69b,0 5px 0 #75766e,0 8px 0 #575a52,0 12px 0 #353930,0 18px 16px #090b0970,0 30px 30px #090b0945; }
  .kb-nameplate { display: flex; align-items: center; justify-content: space-between; gap: 7px; margin: 0 1px 9px; }
  .kb-nameplate strong { font: 800 17px/1 var(--kb-font-mono); letter-spacing: -.1em; }
  .kb-nameplate i { flex: 1; height: 1px; background: #6d7066; }
  .kb-nameplate span, .kb-dial-unit > span { font: 700 9px/1 var(--kb-font-mono); letter-spacing: .08em; }
  .kb-keys { display: grid; grid-template-columns: repeat(8,minmax(0,1fr)); padding: 4px; gap: clamp(3px,.4vw,7px); background: #3d3e36;
    border-radius: 6px; box-shadow: 0 1px 1px #dedccc; }
  .kb-keys button { display: grid; place-items: center; min-width: 0; aspect-ratio: 1.36; padding: 1px; color: #24251e; font: 700 clamp(9px,.83vw,14px)/1 var(--kb-font-mono);
    background-color: var(--kb-key); background-image: linear-gradient(160deg,#ffffff38,transparent 65%,#00000018);
    border: 1px solid #ebe8de; border-bottom: 3px solid #929386; border-radius: 5px; box-shadow: 0 2px 1px #181a16; transition: transform 80ms ease; }
  .kb-keys button[data-rust=true] { color: white; background-color: var(--kb-rust); background-image: none; border-color: #bc6652; border-bottom-color: #62231a; }
  .kb-keys button:active { transform: translateY(2px); box-shadow: none; }
  .kb-keys .kb-wide { grid-column: span 2; aspect-ratio: auto; }
  .kb-console { display: flex; align-items: center; align-content: center; justify-content: space-between; gap: 10px; margin-top: clamp(8px,1vw,16px); }
  .kb-lcd { flex: 1 1 52%; min-width: 0; max-width: 63%; background-color: var(--kb-lcd); color: #33230f; --kw-ink: #33230f;
    border: 3px solid #33362d; border-radius: 5px; padding: 5px 7px; box-shadow: inset 0 2px 4px #65451355, 0 1px 0 #d8d6c8; }
  .kb-lcd-mode, .kb-readings, .kb-reading { display: flex; align-items: center; gap: 4px; }
  .kb-lcd-mode, .kb-readings { justify-content: space-between; }
  .kb-lcd-mode { flex-wrap: wrap; border-bottom: 1px solid #684b22; padding-bottom: 3px; font: 750 clamp(8px,.75vw,12px)/1.1 var(--kb-font-mono); }
  .kb-reading small { font: 700 10px/1 var(--kb-font-mono); }
  .kb-reel { width: 48px; height: 28px; }
  .kb-reading:first-child .kb-reel { width: 60px; }
  .kb-dials { display: flex; justify-content: space-around; gap: clamp(7px,1.8vw,32px); }
  .kb-dial-unit { display: grid; justify-items: center; gap: 5px; }
  .kb-dial { position: relative; width: clamp(38px,4.4vw,70px); aspect-ratio: 1; padding: 0; border-radius: 50%;
    border: 1px solid #353832; background: repeating-conic-gradient(#252824 0deg 2deg,#8c8c7d 2deg 4deg,#40433c 4deg 6deg);
    box-shadow: 0 3px 2px #373a30,0 4px 6px #24251d78; }
  .kb-dial i { display: block; position: absolute; inset: 7%; border: 1px solid #929487; border-radius: 50%; background: radial-gradient(ellipse at 35% 28%,#73766a,#363932 80%); transition: transform var(--kb-tempo) var(--kb-ease); }
  .kb-dial i::before { content: ""; display: block; width: 3px; height: 32%; margin: 3% auto; background: #ece8d7; }
  .kb-specs { grid-area: specs; padding: 18px 0 0; }
  .kb-spec-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; padding-bottom: 15px; border-bottom: 1px solid var(--kb-line); }
  .kb-spec-head h2 { font: 550 clamp(22px,2.25vw,36px)/1.1 var(--kb-font-serif); letter-spacing: -.035em; }
  .kb-filters { display: flex; gap: 4px; flex-wrap: wrap; }
  .kb-filters button { background: var(--kb-panel); color: var(--kb-ink); border: 1px solid var(--kb-line); border-radius: 4px; padding: 6px 10px; font: 600 11px var(--kb-font-mono); }
  .kb-filters [aria-pressed=true] { background: var(--kb-accent); color: var(--kb-accent-ink); }
  .kb-cards { list-style: none; padding: 0; display: grid; gap: 1px; grid-template-columns: repeat(4,minmax(0,1fr)); margin-top: 12px; }
  .kb-cards li { min-width: 0; padding: clamp(11px,1.5vw,24px); background: var(--kb-panel); border-top: 2px solid var(--kb-line); }
  .kb-card-id { display: flex; align-items: start; justify-content: space-between; gap: 6px; color: var(--kb-muted); }
  .kb-card-id svg { width: 49px; height: 38px; color: var(--kb-ink); }
  .kb-cards h3 { margin: 8px 0 5px; font-size: 18px; letter-spacing: -.035em; }
  .kb-cards strong { font: 650 11px var(--kb-font-mono); }
  .kb-cards p { margin-top: 9px; font-size: 13px; line-height: 1.45; color: var(--kb-muted); }
  .kb-order-detail { display: flex; align-items: center; justify-content: space-between; margin: 18px 0; padding-block: 14px; border-block: 1px solid var(--kb-line); }
  .kb-order-detail select { background: var(--kb-raised); padding: 4px; }
  @media (max-width: 1080px) {
    .kb-brand small { display: none; }
    .kb-rail { flex-wrap: wrap; gap: 8px 15px; padding: 9px 0; }
    .kb-pedestal { padding-inline: 1%; }
    .kb-reading { flex-direction: column; gap: 0; }
    .kb-readings { padding-top: 4px; }
  }
  @media (max-width: 800px) {
    .kb-stage { grid-template-columns: minmax(0,.87fr) minmax(0,1.13fr); }
    .kb-hero h1 { font-size: clamp(35px,5.5vw,48px); }
    .kb-cards { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .kb-rail { justify-content: space-between; } .kb-appearance { margin-inline-start: 0; }
    .kb-console { gap: 6px; } .kb-dials { gap: 7px; }
  }
  @media (max-width: 680px) {
    .kb-rail { display: grid; grid-template-columns: minmax(0,1fr) auto; }
    .kb-rail .kb-lines { grid-area: 2/1/3/3; width: 100%; }
    .kb-rail .kb-lines button { flex: 1; }
    .kb-appearance { grid-column: 1 / -1; justify-content: end; }
    .kb-order { grid-area: 1/2; }
    .kb-stage, .kb-stage[data-layout] { grid-template-columns: minmax(0,1fr); grid-template-areas: "hero" "rig" "specs"; padding-top: 18px; }
    .kb-stage[data-layout=specs] { grid-template-areas: "specs" "rig" "hero"; }
    .kb-stage[data-layout=compact] { grid-template-areas: "rig" "hero" "specs"; }
    .kb-hero h1 { max-width: 16ch; font-size: var(--kb-hero-size); }
    .kb-pedestal { padding-block: 25px; }
    .kb-figure-label, .kb-figure-foot { font-size: 9px; } .kb-readings { padding-top: 3px; }
    .kb-reel { width: 45px; height: 24px; } .kb-dials { gap: 12px; } .kb-lcd { max-width: 66%; }
    .kb-card-id { flex-wrap: wrap; } .kb-cards li { padding: 11px; }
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
