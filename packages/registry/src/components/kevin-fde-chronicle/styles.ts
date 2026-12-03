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
  .kf-mast { position: absolute; inset: 0 0 auto; z-index: 4; pointer-events: none; color: #fff; }
  .kf-mast-inner { display: flex; align-items: center; gap: clamp(11px,1.5vw,22px); padding: 10px max(15px,1.45vw); }
  .kf-mast :is(a,button) { pointer-events: auto; filter: drop-shadow(0 1px 6px #000e); }
  .kf-brand { display: inline-flex; align-items: center; gap: 7px; flex: none;
    font: 650 clamp(17px,1.5vw,22px)/1 "Space Grotesk",var(--kf-font-body); letter-spacing: -.045em; margin-inline-end: auto; }
  .kf-nav { display: flex; align-items: center; gap: clamp(14px,1.5vw,22px); font-size: 13px; }
  .kf-nav a { padding-block: 6px; }
  .kf-nav a:hover, .kf-lab-nav a:hover { text-decoration: underline; text-underline-offset: 4px; }
  .kf-site .kf-link:hover { color: var(--kf-accent); }
  .kf-site .kf-lab-trigger { display: grid; place-items: center; flex: none; width: 44px; height: 44px;
    background: transparent; border: 0; color: #fff; padding: 0; }
  .kf-lab-trigger svg { width: 22px; height: 22px; transition: transform 220ms var(--kf-ease); }
  .kf-lab-trigger:hover svg { transform: rotate(45deg); }
  .kf-stage { display: grid; grid-template-columns: minmax(0,1fr); }
  .kf-stage > section { min-width: 0; scroll-margin-top: 18px; }
  .kf-hero { position: relative; display: grid; align-content: end; min-height: 100vh; min-height: 100svh;
    padding: 74px clamp(20px,12vw,210px) 24px max(20px,2.15vw); }
  .kf-hero-port { position: absolute; inset: 0; }
  .kf-hero-card { position: relative; z-index: 3; display: grid; grid-template-columns: minmax(0,1.45fr) minmax(230px,.88fr);
    gap: clamp(24px,3.2vw,48px); min-height: clamp(310px,41svh,406px); padding: clamp(23px,3.1vw,52px);
    background: #000000; color: #fff; }
  .kf-hero-copy { display: flex; flex-direction: column; justify-content: space-between; gap: 22px; min-width: 0; }
  .kf-hero .kf-identity { margin-bottom: 14px; color: #a9b5c7;
    font: 500 clamp(10.5px,.91vw,13px)/1.65 var(--kf-font-mono); letter-spacing: .045em; }
  .kf-hero h1 { font: 560 clamp(40px,4.4vw,64px)/1.04 "Space Grotesk",var(--kf-font-body); letter-spacing: -.04em;
    white-space: pre-line; overflow-wrap: anywhere; }
  .kf-hero .kf-mission { max-width: 37em; margin-top: 14px; color: #a9b5c7; font-size: clamp(13px,1.15vw,16px); }
  .kf-hero-actions, .kf-options, .kf-tabs, .kf-lab-palettes { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .kf-hero-actions { gap: 8px 12px; }
  .kf-hero-actions :is(a,button) { font-size: 13px; font-weight: 600; line-height: 1.35; min-height: 44px; padding: 9px 13px;
    display: inline-flex; align-items: center; gap: 6px; background: transparent; border: 1px solid #767676; border-radius: 0; color: #fff; }
  .kf-hero-actions :is(a,button):hover { background: #151515; border-color: #fff; }
  .kf-hero-actions svg { width: 14px; height: 14px; flex: none; }
  .kf-site .kf-options button:hover { border-color: var(--kf-accent); }
  .kf-instrument-card { min-width: 0; border: 1px solid var(--kf-line); background: var(--kf-surface); }
  .kf-plate-head { padding: 10px 16px; display: flex; align-items: center; justify-content: space-between; gap: 14px; }
  .kf-plate-head { border-bottom: 1px solid var(--kf-line); }
  .kf-plate-head b { font: 650 13px/1.4 var(--kf-font-body); }
  .kf-plate-head span { color: var(--kf-muted);
    font: 500 10px/1.5 var(--kf-font-mono); letter-spacing: .09em; }
  .kf-hero-index { display: grid; gap: 10px; align-content: space-between;
    border-inline-start: 1px solid #27303c; padding-inline-start: clamp(18px,2.2vw,32px); }
  .kf-hero-index > div + div { padding-top: 10px; border-top: 1px solid #27303c; }
  .kf-hero-index dt { margin-bottom: 3px; color: var(--kf-gold-light);
    font: 600 11px/1.4 var(--kf-font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .kf-hero-index dd { font-size: 14px; line-height: 1.5; }
  .kf-hero-index small { display: block; margin-top: 2px; color: #a9b5c7; }
  .kf-chapter { width: 100%; max-width: 1580px; margin-inline: auto; padding: clamp(40px,5vw,78px) var(--kf-gutter); border-bottom: 1px solid var(--kf-line); }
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
  .kf-metrics > section { min-width: 0; } .kf-metrics header > span:nth-child(2) { display: none; }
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
  .kf-site dialog[data-pane="visual"] { position: fixed; inset: 0 0 0 auto; margin: 0 0 0 auto; width: min(560px,100%);
    height: 100dvh; max-height: 100dvh; max-width: 100%; border-radius: 0; border-block: 0; border-inline-end: 0; }
  .kf-dialog-head { margin-bottom: 15px; } .kf-dialog-head .kf-kicker { margin-bottom: 4px; } .kf-dialog-head h2 { font-size: 29px; }
  #kf-lab-close { font-size: 23px; line-height: 1; padding: 5px 9px; }
  .kf-lab-palettes button { display: flex; align-items: center; gap: 7px; }
  .kf-lab-palettes i { width: 15px; height: 15px; border-radius: 50%; display: block; }
  .kf-lab-nav, .kf-lab-preferences { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  .kf-lab-nav { padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid var(--kf-line); font-size: 13px; }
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
  .kf-stage[data-layout="compact"] .kf-chapter { max-width: 1080px; padding-block: 32px; }
  .kf-stage[data-layout="compact"] .kf-projects summary { padding-block: 7px; }
  @media (min-width: 1060px) {
    .kf-stage[data-layout="matrix"] { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .kf-stage[data-layout="matrix"] > :is(.kf-hero,#kf-sandbox,#kf-instruments) { grid-column: 1/-1; }
    .kf-stage[data-layout="matrix"] .kf-metrics,.kf-stage[data-layout="matrix"] .kf-timeline { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .kf-stage[data-layout="matrix"] .kf-principles { grid-template-columns: 1fr; }
    .kf-stage[data-layout="matrix"] .kf-projects summary { grid-template-columns: 50px 1fr auto; gap: 10px; }
    .kf-stage[data-layout="matrix"] .kf-project-result { grid-column: 2; }
    .kf-stage[data-layout="matrix"] .kf-expand { grid-column: 3; grid-row: 1; }
  }
  @media (max-width: 1059px) {
    .kf-stage[data-layout="matrix"] .kf-chapter { padding-inline: calc(var(--kf-gutter) + 9px); }
    .kf-stage[data-layout="compact"] .kf-chapter { padding-inline: max(12px,calc(var(--kf-gutter) - 9px)); }
    .kf-hero { padding-inline-end: max(20px,5vw); }
    .kf-principles { grid-template-columns: 105px 1fr; }
  }
  @media (max-width: 720px) {
    .kf-nav { display: none; }
    .kf-hero { padding-inline: 14px; padding-bottom: 16px; }
    .kf-hero-card { grid-template-columns: minmax(0,1fr); gap: 18px; padding: clamp(17px,3.5vw,24px); }
    .kf-hero h1 { font-size: clamp(30px,6.65vw,48px); }
    .kf-hero-index { border-inline-start: 0; border-top: 1px solid #27303c; padding: 13px 0 0;
      grid-template-columns: repeat(3,minmax(0,1fr)); align-content: start; }
    .kf-hero-index > div + div { border-top: 0; padding-top: 0; }
    .kf-hero-index dd { font-size: 12px; }
    .kf-hero-index small { font-size: 11px; }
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
    .kf-hero-actions :is(a,button) { min-height: 38px; font-size: 12px; padding: 7px 8px; }
    .kf-hero-index { grid-template-columns: minmax(0,1fr); gap: 6px; }
    .kf-hero-index > div { display: grid; grid-template-columns: minmax(104px,.8fr) minmax(0,1.2fr); gap: 8px; }
    .kf-hero-index dt { padding-top: 2px; }
    .kf-metrics { gap: 5px; } .kf-options { gap: 5px; } .kf-options button { padding: 6px 9px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .kf-site *, .kf-site *::before, .kf-site *::after { animation-duration: 0s; transition-duration: 0s; scroll-behavior: auto; }
  }
  html[data-reduced-motion="true"] .kf-site * { animation-duration: 0s; transition-duration: 0s; }
}`;
