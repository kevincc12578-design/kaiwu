import { buildKevinThemeCss } from './kevin-theme.js';

export const KEVIN_STYLES_CSS = `
@layer tokens, base, components;
${buildKevinThemeCss()}
@layer base {
  html { color-scheme: dark; }
  html[data-theme="light"] { color-scheme: light; }
  body { margin: 0; background: var(--kf-bg); color: var(--kf-ink); }
  .kf-site, .kf-site *, .kf-site *::before, .kf-site *::after { box-sizing: border-box; }
  .kf-site { position: relative; isolation: isolate; min-width: 0; background: var(--kf-bg); color: var(--kf-ink);
    font: 15px/1.6 var(--kf-font-body); text-align: left; -webkit-font-smoothing: antialiased; }
  .kf-site :is(h1,h2,h3,p,ul,ol,dl,dd,figure) { margin: 0; }
  .kf-site :is(ul,ol) { list-style: none; padding: 0; }
  .kf-site button, .kf-site a, .kf-site input { font: inherit; }
  .kf-site button { cursor: pointer; color: inherit; border: 1px solid var(--kf-line); border-radius: var(--kf-radius);
    padding: 7px 12px; background: var(--kf-surface); line-height: 1.4; }
  .kf-site button:disabled { cursor: default; }
  .kf-site a { color: inherit; text-decoration: none; }
  .kf-site :is(a,button,summary,input):focus-visible { outline: 2px solid var(--kf-accent); outline-offset: 3px; }
  .kf-site :is(a,button,summary) { touch-action: manipulation; transition: border-color 140ms var(--kf-ease); }
  .kf-site [hidden], .kf-site dialog:not([open]) { display: none; }
  .kf-site h1, .kf-site h2, .kf-site h3 { text-wrap: pretty; }
  .kf-site h2 { font: 740 clamp(29px,3.5vw,53px)/1.12 var(--kf-font-display); letter-spacing: -.045em; }
  .kf-site h3 { font-size: 18px; line-height: 1.4; }
  .kf-site small { font-size: 12px; }
  .kf-mono, .kf-kicker, .kf-count, .kf-period { font-family: var(--kf-font-mono); }
  .kf-site .kf-kicker { font: 600 11px/1.45 var(--kf-font-mono); letter-spacing: .14em;
    text-transform: uppercase; color: var(--kf-accent); margin-bottom: 12px; }
  .kf-accent { color: var(--kf-accent); }
}
@layer components {
  .kf-canvas-host { position: fixed; left: 0; top: 0; z-index: 2; pointer-events: none; }
  .kf-site[data-gpu-fallback="true"] .kf-canvas-host { visibility: hidden; }
  .kf-port { position: relative; width: 100%; margin: 0; }
  .kf-vector { display: none; width: 100%; height: 100%; position: absolute; inset: 0; background: var(--kf-midnight); }
  .kf-site[data-gpu-fallback="true"] .kf-vector { display: block; }
  .kf-mast { border-bottom: 1px solid var(--kf-line); background: var(--kf-bg); }
  .kf-mast-inner, .kf-stage { max-width: 1580px; margin-inline: auto; padding-inline: var(--kf-gutter); }
  .kf-mast-inner { min-height: 68px; display: flex; align-items: center; gap: clamp(16px,3vw,54px); }
  .kf-brand { display: inline-flex; align-items: center; gap: 10px; flex: none;
    font: 800 17px/1 var(--kf-font-display); letter-spacing: .07em; }
  .kf-brand svg { color: var(--kf-accent); }
  .kf-nav, .kf-toolbar, .kf-swatches, .kf-layouts { display: flex; align-items: center; }
  .kf-nav { gap: clamp(10px,1.8vw,28px); color: var(--kf-muted); font-size: 13px; }
  .kf-nav a:hover, .kf-site .kf-link:hover { color: var(--kf-accent); }
  .kf-toolbar { margin-left: auto; gap: 10px; }
  .kf-layouts { padding-left: 10px; border-left: 1px solid var(--kf-line); }
  .kf-toolbar :is(.kf-mode,.kf-swatches button,.kf-layouts button) { display: grid; place-items: center;
    width: 29px; height: 30px; padding: 0; border-color: transparent; background: transparent; color: var(--kf-muted); }
  .kf-toolbar .kf-layouts button[aria-pressed="true"], .kf-toolbar .kf-mode:hover {
    background: var(--kf-surface); color: var(--kf-accent); border-color: var(--kf-line); }
  .kf-swatches i, .kf-lab-palettes i { width: 15px; height: 15px; border-radius: 50%; display: block; }
  .kf-swatches button[aria-pressed="true"] i { outline: 1px solid var(--kf-ink); outline-offset: 3px; }
  .kf-site .kf-lab-trigger { white-space: nowrap; background: var(--kf-ink); border-color: var(--kf-ink); color: var(--kf-bg);
    font: 700 12px/1.3 var(--kf-font-mono); padding: 9px 13px; }
  .kf-lab-trigger span { margin-left: 5px; }
  .kf-stage { display: grid; grid-template-columns: minmax(0,1fr); }
  .kf-stage > section { min-width: 0; scroll-margin-top: 18px; }
  .kf-hero { display: grid; grid-template-columns: minmax(0,1.05fr) minmax(0,.95fr); align-items: center;
    gap: clamp(22px,3.4vw,55px); padding-top: clamp(34px,5.6vw,86px); }
  .kf-hero .kf-identity { display: inline-flex; align-items: center; gap: 9px; line-height: 1.8; }
  .kf-identity i { width: 7px; height: 7px; flex: none; background: var(--kf-accent); }
  .kf-hero h1 { font: 760 clamp(52px,6.8vw,110px)/.99 var(--kf-font-display); letter-spacing: -.069em;
    white-space: pre-line; overflow-wrap: anywhere; }
  .kf-hero .kf-mission { max-width: 37em; margin-top: 24px; color: var(--kf-muted); font-size: clamp(15px,1.35vw,20px); line-height: 1.75; }
  .kf-hero-actions, .kf-options, .kf-tabs, .kf-lab-palettes { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .kf-hero-actions { gap: 12px; margin-top: clamp(22px,2.7vw,42px); }
  .kf-hero-actions :is(a,button) { font-size: 14px; font-weight: 650; line-height: 1; min-height: 43px; padding: 11px 16px;
    display: inline-flex; align-items: center; justify-content: center; gap: 19px; border-radius: var(--kf-radius); }
  .kf-site .kf-primary { background: var(--kf-accent); color: var(--kf-bg); border: 1px solid var(--kf-accent); }
  .kf-site .kf-secondary { color: var(--kf-ink); background: transparent; }
  .kf-secondary:hover, .kf-site .kf-options button:hover { border-color: var(--kf-accent); }
  .kf-field-card, .kf-instrument-card { min-width: 0; border: 1px solid var(--kf-line); background: var(--kf-surface); }
  .kf-plate-head, .kf-field-foot { padding: 10px 16px; display: flex; align-items: center; justify-content: space-between; gap: 14px; }
  .kf-plate-head { border-bottom: 1px solid var(--kf-line); }
  .kf-plate-head b { font: 650 13px/1.4 var(--kf-font-body); }
  .kf-plate-head span, .kf-field-foot span, .kf-hero-index dt { color: var(--kf-muted);
    font: 500 10px/1.5 var(--kf-font-mono); letter-spacing: .09em; }
  .kf-hero-port { height: clamp(285px,27.4vw,440px); }
  .kf-field-foot { padding-block: 9px; border-top: 1px solid var(--kf-line); }
  .kf-ruler { flex: 1; max-width: 90px; height: 7px; background: repeating-linear-gradient(90deg,var(--kf-muted) 0 1px,transparent 1px 6px); }
  .kf-hero-index { grid-column: 1/-1; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); border-block: 1px solid var(--kf-line); }
  .kf-hero-index > div { padding: 16px 20px; border-left: 1px solid var(--kf-line); }
  .kf-hero-index > div:first-child { padding-left: 0; border: 0; }
  .kf-hero-index dt { text-transform: uppercase; margin-bottom: 4px; }
  .kf-hero-index dd { font-size: 14px; font-weight: 600; }
  .kf-chapter { padding-block: clamp(40px,5vw,78px); border-bottom: 1px solid var(--kf-line); }
  .kf-heading, .kf-metric-head, .kf-dialog-head, .kf-lab-mode, .kf-dialog-foot { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .kf-heading { margin-bottom: 26px; align-items: end; }
  .kf-heading .kf-kicker { margin-bottom: 7px; }
  .kf-count { color: var(--kf-muted); font-size: 12px; }
  .kf-options button, .kf-tabs button, .kf-lab-palettes button { font-size: 13px; }
  .kf-options button[aria-pressed="true"], .kf-tabs [aria-selected="true"], .kf-tabs [aria-pressed="true"],
  .kf-lab-palettes button[aria-pressed="true"] { border-color: var(--kf-accent); color: var(--kf-accent); }
  .kf-projects { margin-top: 20px; border-top: 1px solid var(--kf-line); }
  .kf-projects li { border-bottom: 1px solid var(--kf-line); }
  .kf-projects summary { display: grid; grid-template-columns: 74px minmax(0,1.1fr) minmax(0,.8fr) auto;
    align-items: center; gap: clamp(12px,2.5vw,36px); padding: 15px 4px; list-style: none; cursor: pointer; }
  .kf-projects summary::-webkit-details-marker { display: none; }
  .kf-card-art { display: grid; place-items: center; height: 54px; border: 1px solid var(--kf-line); color: var(--kf-accent);
    background: linear-gradient(var(--kf-line) 1px,transparent 1px) 0 -1px/12px 12px,
      linear-gradient(90deg,var(--kf-line) 1px,transparent 1px) -1px 0/12px 12px,var(--kf-surface); }
  .kf-project-drawing { width: 45px; height: 39px; background: var(--kf-surface); }
  .kf-project-name { display: grid; gap: 2px; }
  .kf-project-name small, .kf-project-result, .kf-timeline p, .kf-principles p { color: var(--kf-muted); }
  .kf-project-name strong { font-size: clamp(15px,1.45vw,21px); line-height: 1.45; }
  .kf-project-result { font-size: 13px; }
  .kf-expand { font: 500 21px/1 var(--kf-font-mono); color: var(--kf-accent); }
  details[open] .kf-expand { transform: rotate(45deg); }
  .kf-debrief { max-width: 72ch; margin: 0 0 22px clamp(25px,8vw,116px); }
  .kf-debrief p + p { margin-top: 10px; font-size: 12px; color: var(--kf-muted); }
  .kf-metric-head { margin: 26px 0 12px; }
  .kf-site .kf-link { padding: 3px 0; border: 0; background: transparent; color: var(--kf-muted); font-size: 13px; cursor: pointer; }
  .kf-metrics { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 10px;
    --kw-ink: var(--kf-ink); --kw-ink-muted: var(--kf-muted); --kw-accent: var(--kf-accent); --kw-accent-ink: var(--kf-bg);
    --kw-surface: var(--kf-surface); --kw-surface-elevated: var(--kf-surface); --kw-bg: var(--kf-surface);
    --kw-border: transparent; --kw-radius-sm: var(--kf-radius); --kw-radius-md: 0; --kw-radius-lg: var(--kf-radius);
    --kw-shadow-sm: none; --kw-font-mono: var(--kf-font-mono); --kw-font-sans: var(--kf-font-body); }
  .kf-metrics > section { min-width: 0; } .kf-metrics header > span:last-child { display: none; }
  .kf-metrics [aria-label="滚轮数值预设"] > button { display: none; }
  .kf-timeline { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); }
  .kf-timeline li { position: relative; border-top: 1px solid var(--kf-line); padding: 21px 18px 10px 0; }
  .kf-timeline li::before { content: ''; position: absolute; left: 0; top: -3px; background: var(--kf-accent); width: 6px; height: 6px; }
  .kf-period { color: var(--kf-muted); font-size: 12px; }
  .kf-timeline h3 { margin-block: 10px 5px; } .kf-timeline p { font-size: 13px; }
  .kf-principles { border-top: 1px solid var(--kf-line); margin-top: 22px; padding-top: 21px; display: grid; grid-template-columns: 150px 1fr; gap: 16px; }
  .kf-principles p { margin-top: 12px; }
  .kf-tabs { border-bottom: 1px solid var(--kf-line); margin-bottom: 18px; }
  .kf-tabs button { border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: transparent; padding: 9px 11px; }
  .kf-forming:not([hidden]), .kf-ledger:not([hidden]), .kf-instruments { display: grid; }
  .kf-forming, .kf-ledger, .kf-instruments { grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: clamp(20px,3vw,48px); }
  .kf-model { height: clamp(225px,21vw,330px); }
  .kf-profile-row, .kf-serials { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .kf-profile-row { padding: 8px 16px; border-top: 1px solid var(--kf-line); }
  .kf-profile-row b, .kf-profile-row small, .kf-serials b, .kf-serials small { display: block; }
  .kf-profile-row small, .kf-serials small { color: var(--kf-muted); }
  .kf-section-profile { width: 48%; max-width: 200px; height: auto; }
  .kf-form-controls h3, .kf-capabilities h3, .kf-lab-content h3 { margin-bottom: 12px; }
  .kf-range { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 4px 12px; margin-block: 16px; }
  .kf-range label { color: var(--kf-muted); font-size: 13px; } .kf-range output { font: 600 13px/1.4 var(--kf-font-mono); }
  .kf-range input { grid-column: 1/-1; width: 100%; margin: 0; min-height: 18px; accent-color: var(--kf-accent); cursor: pointer; }
  .kf-results { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); border-top: 1px solid var(--kf-line); }
  .kf-results > div { padding: 11px 0; } .kf-results dt { color: var(--kf-muted); font-size: 12px; }
  .kf-results dd { font: 600 17px/1.65 var(--kf-font-mono); }
  .kf-verdict, .kf-mold-state { display: flex; align-items: center; gap: 15px; flex-wrap: wrap; }
  .kf-verdict { padding: 12px 14px; background: var(--kf-surface); border-inline-start: 3px solid var(--kf-accent); }
  .kf-verdict span { font-size: 12px; color: var(--kf-muted); } .kf-verdict strong { color: var(--kf-accent); }
  .kf-serials { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); background: var(--kf-surface); border: 1px solid var(--kf-line); padding: 16px; }
  .kf-serials b { font: 650 15px/1.75 var(--kf-font-mono); } .kf-ledger .kf-mold-state { margin-block: 16px; font-size: 13px; }
  .kf-audit ol { max-height: 310px; overflow: auto; margin-top: 10px; }
  .kf-audit li { display: flex; align-items: baseline; gap: 10px; padding: 8px 2px; border-bottom: 1px solid var(--kf-line); }
  .kf-audit b { color: var(--kf-accent); font: 600 11px/1.5 var(--kf-font-mono); } .kf-audit li span { font-size: 13px; }
  .kf-capabilities ul { margin-top: 18px; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 0 12px; }
  .kf-capabilities li { border-bottom: 1px solid var(--kf-line); padding: 7px 0; font-family: var(--kf-font-mono); overflow-wrap: anywhere; }
  .kf-contacts { display: grid; gap: 12px; margin-top: 28px; border-top: 1px solid var(--kf-line); padding-top: 20px; }
  .kf-contacts > div { display: flex; flex-wrap: wrap; gap: 10px; }
  .kf-contacts button { text-align: left; user-select: text; overflow-wrap: anywhere; }
  .kf-contacts small { display: block; color: var(--kf-muted); } .kf-contacts span { font: 500 13px/1.6 var(--kf-font-mono); }
  .kf-site dialog { box-sizing: border-box; margin: auto; color: var(--kf-ink); background: var(--kf-surface); border: 1px solid var(--kf-line);
    border-radius: var(--kf-radius); padding: clamp(17px,3vw,32px); width: min(640px,calc(100% - 26px)); max-height: 86dvh; overflow: auto; }
  .kf-site dialog::backdrop { background: rgb(3 9 17 / .78); }
  .kf-dialog-head { margin-bottom: 15px; } .kf-dialog-head .kf-kicker { margin-bottom: 4px; } .kf-dialog-head h2 { font-size: 29px; }
  #kf-lab-close { font-size: 23px; line-height: 1; padding: 5px 9px; }
  .kf-lab-palettes button { display: flex; align-items: center; gap: 7px; }
  .kf-spectrum { display: flex; gap: 2px; margin: 12px 0 20px; } .kf-spectrum i { display: block; flex: 1; height: 8px; }
  .kf-spectrum i:nth-child(1) { background: var(--kf-midnight); } .kf-spectrum i:nth-child(2) { background: var(--kf-cobalt); }
  .kf-spectrum i:nth-child(3) { background: var(--kf-cyan); } .kf-spectrum i:nth-child(4) { background: var(--kf-ice); }
  .kf-spectrum i:nth-child(5) { background: var(--kf-gold); } .kf-spectrum i:nth-child(6) { background: var(--kf-gold-light); }
  .kf-spectrum i:nth-child(7) { background: var(--kf-corona); } .kf-spectrum i:nth-child(8) { background: var(--kf-twilight); }
  .kf-lab-mode,.kf-dialog-foot { flex-wrap: wrap; border-top: 1px solid var(--kf-line); padding-top: 14px; font-size: 13px; }
  .kf-dialog-foot { justify-content: end; margin-top: 18px; gap: 8px; } .kf-dialog-foot output { margin-right: auto; overflow-wrap: anywhere; }
  .kf-resume dt { font-weight: 700; margin-top: 14px; } .kf-resume dd,.kf-resume p { color: var(--kf-muted); }
  .kf-copy-buffer { position: absolute; left: 0; width: 1px; height: 1px; opacity: 0; }
  .kf-toast:not(:empty) { position: fixed; z-index: 4; right: 14px; bottom: 14px; max-width: calc(100% - 28px); background: var(--kf-surface);
    border: 1px solid var(--kf-line); padding: 10px 16px; color: var(--kf-ink); border-radius: var(--kf-radius); overflow-wrap: anywhere; }
  .kf-stage[data-layout="compact"] { max-width: 1080px; }
  .kf-stage[data-layout="compact"] .kf-chapter { padding-block: 32px; }
  .kf-stage[data-layout="compact"] .kf-hero { padding-top: 28px; }
  .kf-stage[data-layout="compact"] .kf-projects summary { padding-block: 7px; }
  @media (min-width: 1060px) {
    .kf-stage[data-layout="matrix"] { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 0 34px; }
    .kf-stage[data-layout="matrix"] > :is(.kf-hero,#kf-sandbox,#kf-instruments) { grid-column: 1/-1; }
    .kf-stage[data-layout="matrix"] .kf-hero { grid-template-columns: minmax(0,.84fr) minmax(0,1.16fr); }
    .kf-stage[data-layout="matrix"] .kf-metrics,.kf-stage[data-layout="matrix"] .kf-timeline { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .kf-stage[data-layout="matrix"] .kf-principles { grid-template-columns: 1fr; }
    .kf-stage[data-layout="matrix"] .kf-projects summary { grid-template-columns: 50px 1fr auto; gap: 10px; }
    .kf-stage[data-layout="matrix"] .kf-project-result { grid-column: 2; }
    .kf-stage[data-layout="matrix"] .kf-expand { grid-column: 3; grid-row: 1; }
  }
  @media (max-width: 1059px) {
    .kf-stage[data-layout="matrix"] { padding-inline: calc(var(--kf-gutter) + 9px); }
    .kf-stage[data-layout="compact"] { padding-inline: max(12px,calc(var(--kf-gutter) - 9px)); }
    .kf-nav { display: none; }
    .kf-hero { grid-template-columns: minmax(0,1fr) minmax(0,.92fr); }
    .kf-hero h1 { font-size: clamp(47px,7.4vw,78px); }
    .kf-principles { grid-template-columns: 105px 1fr; }
  }
  @media (max-width: 720px) {
    .kf-mast-inner { flex-wrap: wrap; gap: 7px 12px; padding-block: 10px; }
    .kf-toolbar { gap: 3px; } .kf-layouts { padding-left: 3px; }
    .kf-brand { font-size: 13px; gap: 4px; } .kf-brand svg { width: 22px; height: 24px; }
    .kf-toolbar :is(.kf-mode,.kf-swatches button,.kf-layouts button) { width: 24px; }
    .kf-site .kf-lab-trigger { padding: 6px 8px; font-size: 11px; } .kf-lab-trigger span { margin-left: 1px; }
    .kf-hero { grid-template-columns: minmax(0,1fr); gap: 22px; }
    .kf-hero h1 { font-size: clamp(50px,10.5vw,72px); }
    .kf-hero .kf-mission { max-width: 34em; margin-top: 14px; }
    .kf-hero-port { height: clamp(210px,48vw,285px); }
    .kf-hero-index > div { padding: 11px 8px; } .kf-hero-index dd { font-size: 12px; }
    .kf-heading { margin-bottom: 16px; }
    .kf-projects summary { grid-template-columns: 49px minmax(0,1fr) 20px; gap: 4px 11px; padding: 12px 0; }
    .kf-card-art { grid-row: 1/3; height: 48px; }
    .kf-project-result { grid-column: 2; font-size: 12px; } .kf-expand { grid-column: 3; grid-row: 1/3; }
    .kf-debrief { margin: 0 0 14px; font-size: 13px; }
    .kf-metrics, .kf-timeline { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .kf-forming, .kf-ledger, .kf-instruments, .kf-principles { grid-template-columns: minmax(0,1fr); }
    .kf-timeline li { padding-block: 16px; } .kf-timeline h3 { font-size: 16px; }
    .kf-dialog-head h2 { font-size: 24px; } .kf-model { height: 220px; }
  }
  @media (max-width: 420px) {
    .kf-toolbar { margin-left: 0; justify-content: space-between; flex: 1 1 100%; }
    .kf-brand { font-size: 15px; } .kf-toolbar :is(.kf-mode,.kf-swatches button,.kf-layouts button) { width: 29px; }
    .kf-metrics { gap: 5px; } .kf-options { gap: 5px; } .kf-options button { padding: 6px 9px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .kf-site *, .kf-site *::before, .kf-site *::after { animation-duration: 0s; transition-duration: 0s; scroll-behavior: auto; }
  }
  html[data-reduced-motion="true"] .kf-site * { animation-duration: 0s; transition-duration: 0s; }
}`;
