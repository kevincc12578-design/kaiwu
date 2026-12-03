import { AURORA_PALETTE_CSS } from './aurora-theme.js';

export const AURORA_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer tokens {
  :root {
    --df-bg:#000000; --df-surface:#0b0d14; --df-raised:#151a25; --df-ink:#ffffff; --df-muted:#a8b3c4; --df-line:#39444f;
    --df-accent:#bbf698; --df-accent-ink:#132518; --df-secondary:#68dceb; --df-tertiary:#f29acb;
    --df-display:"Space Grotesk","Inter",Arial,sans-serif; --df-body:"Inter",Arial,sans-serif;
    --df-mono:"IBM Plex Mono",Consolas,monospace; --df-serif:"Instrument Serif",Georgia,serif;
    --df-gutter:clamp(16px,3.5vw,64px); --df-gap:clamp(12px,1.7vw,26px); --df-measure:1680px;
    --df-radius:6px; --df-cut:clamp(240px,calc(44vw - 188px),456px); --df-ease:cubic-bezier(0.22,1,0.36,1);
  }
  html[data-theme="light"] {
    color-scheme:light; --df-bg:#f6f7f2; --df-surface:#ffffff; --df-raised:#e9eee9;
    --df-ink:#152124; --df-muted:#405256; --df-line:#a9b7b6;
  }
  html[data-theme="dark"] { color-scheme:dark; }
  ${AURORA_PALETTE_CSS}
}
@layer reset {
  body:has(.df-site) { margin:0; background:var(--df-bg); }
  .df-site *, .df-site *::before, .df-site *::after, .df-site { box-sizing:border-box; }
  .df-site :where(h1,h2,h3,p,figure,blockquote,ul,dl,dd) { margin:0; }
  .df-site :where(ul) { padding:0; list-style:none; }
  .df-site button, .df-site input { font:inherit; color:inherit; }
  .df-site button, .df-site a { touch-action:manipulation; }
  .df-site button { border:0; background:none; padding:0; cursor:pointer; }
  .df-site a { color:inherit; text-decoration:none; }
  .df-site :focus-visible { outline:3px solid var(--df-secondary); outline-offset:3px; }
}
@layer base-layout {
  .df-site { position:relative; isolation:isolate; width:100%; min-width:0; margin:auto; background:var(--df-bg); color:var(--df-ink);
    font:400 16px/1.5 var(--df-body); -webkit-font-smoothing:antialiased; text-align:left; }
  .df-site [hidden] { display:none; }
  .df-plate-library { position:absolute; pointer-events:none; }
  .df-host { position:fixed; inset:0; z-index:0; pointer-events:none; }
  .df-site[data-gpu-fallback="true"] .df-host { visibility:hidden; }
  .df-stage { position:relative; z-index:1; }
  .df-skip { position:absolute; left:var(--df-gutter); top:0; transform:translateY(-125%); padding:.6rem; background:var(--df-surface); z-index:4; }
  .df-skip:focus { transform:none; }
  .df-mast { position:absolute; inset:0 0 auto; z-index:2; display:flex; align-items:center; justify-content:space-between;
    padding:10px max(12px,1.25vw); pointer-events:none; color:#fff; }
  .df-mast :is(a,button) { pointer-events:auto; filter:drop-shadow(0 1px 5px #000d); }
  .df-brand { display:inline-flex; align-items:center; gap:5px; flex:none; }
  .df-duet { width:9px; height:20px; }
  .df-word { width:clamp(92px,8.3vw,119px); height:auto; }
  .df-site .df-lab-trigger { display:grid; place-items:center; width:44px; height:44px; color:#fff; }
  .df-lab-trigger svg { width:24px; height:24px; transition:transform 220ms var(--df-ease); }
  .df-lab-trigger:hover svg { transform:rotate(45deg); }
  .df-controls, .df-toolgroup, .df-presets, .df-actions, .df-filters, .df-lab-nav, .df-quote-nav { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
  .df-controls { gap:8px; margin:12px 0; }
  .df-presets { flex-basis:100%; }
  .df-toolgroup { gap:3px; }
  .df-toolgroup button, .df-quote-nav button, .df-close {
    min-height:34px; color:var(--df-muted); border:1px solid transparent; border-radius:var(--df-radius);
  }
  .df-layouts button { padding:4px 9px; font-size:12px; text-transform:capitalize; }
  .df-toolgroup button[aria-pressed="true"] { background:var(--df-raised); color:var(--df-ink); border-color:var(--df-line); }
  .df-presets i { width:13px; height:13px; flex:none; border-radius:50%; background:var(--swatch); box-shadow:inset 0 0 0 1px #ffffff65; }
  .df-site :is(.df-close,.df-quote-nav button,.df-toolgroup button,.df-presets button):hover,
  .df-presets button[aria-pressed="true"] { background:var(--df-raised); color:var(--df-ink); }
  .df-stage > section { min-width:0; }
  .df-cover { position:relative; display:grid; align-content:end; min-height:100vh; min-height:100svh;
    padding:72px max(16px,1.4vw) clamp(16px,2.67svh,24px) var(--df-cut); }
  .df-hero-port, .df-dot-port { position:absolute; inset:0; pointer-events:none; }
  .df-vector { width:100%; height:100%; display:block; }
  .df-site[data-gpu-fallback="false"] .df-vector { visibility:hidden; }
  html[data-low-gpu="true"] .df-site .df-vector { visibility:visible; }
  html[data-low-gpu="true"] .df-host { visibility:hidden; }
  .df-hero-card { position:relative; display:flex; flex-direction:column; align-items:flex-start; justify-content:space-between;
    gap:24px; min-height:clamp(308px,44svh,430px); padding:clamp(24px,2.7vw,42px); background:#000000; color:#fff; }
  .df-kicker { font:550 11px/1.5 var(--df-mono); text-transform:uppercase; letter-spacing:.1em; color:var(--df-muted); }
  .df-site h1, .df-site h2, .df-site h3 { font-family:var(--df-display); text-wrap:balance; }
  .df-site h1 { font-size:clamp(42px,5.85vw,76px); line-height:.96; letter-spacing:-.055em; font-weight:520; overflow-wrap:anywhere; }
  .df-hero-card sup { display:inline-block; margin:.18em 0 0 .16em; vertical-align:top; font-size:.265em; letter-spacing:0; }
  .df-site h2 { font-size:clamp(35px,4.8vw,80px); line-height:1.03; letter-spacing:-.062em; font-weight:500; }
  .df-site h3 { font-size:clamp(20px,2vw,32px); line-height:1.18; letter-spacing:-.037em; font-weight:540; }
  .df-actions { gap:clamp(8px,1.1vw,16px); }
  .df-cta, .df-filters button, .df-presets button, .df-small-button, .df-email button {
    display:inline-flex; align-items:center; justify-content:center; gap:10px; border-radius:var(--df-radius);
    min-height:39px; padding:8px 13px; border:1px solid var(--df-line); font-size:13px; font-weight:550;
  }
  .df-site .df-cta { min-height:clamp(42px,3.45vw,50px); border:1px solid #767676; border-radius:0; padding:9px clamp(12px,1.35vw,20px); color:#fff; }
  .df-site .df-cta:hover { border-color:#fff; background:#151515; }
  .df-site .df-email button { background:var(--df-accent); color:var(--df-accent-ink); border-color:var(--df-accent); }
  .df-text-link { text-decoration:underline; text-underline-offset:4px; font-size:13px; }
  .df-section { margin-inline:max(var(--df-gutter),calc((100% - var(--df-measure))/2)); border-top:1px solid var(--df-line); padding-block:clamp(43px,6.4vw,110px); }
  .df-statement { position:relative; display:grid; align-content:center; min-height:clamp(260px,41vw,480px); border-top:1px solid var(--df-line); }
  .df-statement-copy { position:relative; width:fit-content; max-width:min(88%,770px); margin-left:clamp(8px,5vw,84px); padding:clamp(14px,2vw,34px); background:var(--df-bg); }
  .df-statement-copy h2 { margin-block:.2em .28em; max-width:17ch; }
  .df-statement-copy p:last-child { color:var(--df-muted); max-width:52ch; margin-top:.65em; }
  .df-heading { display:flex; align-items:end; justify-content:space-between; flex-wrap:wrap; gap:var(--df-gap); margin-bottom:clamp(20px,3vw,44px); }
  .df-heading .df-kicker { margin-bottom:.7rem; }
  .df-filters { margin-bottom:18px; }
  .df-filters button, .df-presets button { color:var(--df-muted); }
  .df-site :is(.df-filters,.df-presets) button[aria-pressed="true"] { color:var(--df-accent-ink); background:var(--df-accent); border-color:var(--df-accent); }
  .df-count { margin-left:auto; color:var(--df-muted); font:12px/1.4 var(--df-mono); }
  .df-wall { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:var(--df-gap); }
  .df-company { width:100%; text-align:left; display:block; }
  .df-art { display:block; width:100%; aspect-ratio:1.6; background:var(--df-raised); }
  .df-company-line { display:flex; align-items:baseline; justify-content:space-between; gap:10px; font-size:clamp(18px,1.7vw,28px); font-weight:550; letter-spacing:-.035em; margin:9px 0 2px; }
  .df-company-line b { color:var(--df-muted); font-size:14px; transition:transform 180ms var(--df-ease); }
  .df-company:hover .df-company-line b, .df-company:focus-visible .df-company-line b { transform:translate(2px,-2px); }
  .df-company small { display:block; font:13px/1.5 var(--df-body); color:var(--df-muted); }
  .df-company:hover .df-company-line { color:var(--df-accent); }
  .df-metric { display:grid; grid-template-columns:auto minmax(0,23ch); align-items:center; justify-content:start; gap:clamp(10px,2vw,30px); margin-top:clamp(20px,3vw,52px); }
  .df-metric .kw-root { --kw-bg:transparent; --kw-surface:transparent; --kw-border:transparent; --kw-shadow-sm:none; --kw-ink:var(--df-ink);
    --kw-ink-muted:var(--df-muted); --kw-font-sans:var(--df-display); --kw-font-mono:var(--df-mono); }
  .df-metric .kw-root > header { position:absolute; width:1px; height:1px; clip-path:inset(50%); visibility:hidden; }
  .df-metric p { color:var(--df-muted); max-width:23ch; }
  .df-builder-grid, .df-approach-grid, .df-network-grid, .df-insights { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:clamp(22px,4vw,72px); }
  .df-builders h2 { max-width:10ch; margin-top:.17em; }
  .df-quotes { margin:0; border-left:1px solid var(--df-line); padding-left:var(--df-gap); }
  .df-quotes blockquote { font:400 clamp(22px,2.4vw,39px)/1.19 var(--df-serif); }
  .df-quotes figcaption { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:1.3rem; }
  .df-quotes figcaption small { display:block; color:var(--df-muted); }
  .df-quote-nav { flex-wrap:nowrap; }
  .df-quote-nav button, .df-close { width:36px; border-color:var(--df-line); }
  .df-approach-grid { align-items:stretch; }
  .df-bearing-list { display:grid; align-content:start; }
  .df-bearing-list button, .df-news button { width:100%; display:flex; align-items:center; text-align:left; gap:12px; padding:14px 4px; border-bottom:1px solid var(--df-line); }
  .df-bearing-list button { font-size:clamp(16px,1.45vw,23px); }
  .df-bearing-list button span { color:var(--df-muted); font:12px/1 var(--df-mono); }
  .df-bearing-list button[aria-pressed="true"] { color:var(--df-accent); box-shadow:inset 3px 0 var(--df-accent); padding-left:14px; }
  .df-bearing { padding:clamp(22px,3vw,48px); border:1px solid var(--df-line); background:var(--df-surface); display:grid; align-content:center; gap:12px; }
  .df-bearing svg { width:66px; color:var(--df-tertiary); }
  .df-bearing p:last-child { color:var(--df-muted); max-width:48ch; }
  .df-network-grid { gap:var(--df-gap); }
  .df-exhibit { border:1px solid var(--df-line); display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); align-items:center; padding:clamp(12px,2vw,35px); gap:var(--df-gap); }
  .df-proxy { position:relative; width:100%; aspect-ratio:1; }
  .df-exhibit figcaption p { margin-top:.5rem; color:var(--df-muted); font-size:14px; }
  .df-insights { align-items:start; margin-top:clamp(40px,7vw,100px); border-top:1px solid var(--df-line); padding-top:clamp(30px,4vw,65px); }
  .df-insights h2 { font-size:clamp(32px,3.5vw,56px); }
  .df-news { margin-top:1rem; }
  .df-news button { justify-content:space-between; }
  .df-news strong { display:block; font-weight:550; }
  .df-news small { font:11px/1.6 var(--df-mono); color:var(--df-muted); }
  .df-email { padding:clamp(18px,3vw,40px); background:var(--df-surface); border:1px solid var(--df-line); }
  .df-email label { font-size:13px; color:var(--df-muted); display:block; margin:1.2rem 0 .4rem; }
  .df-email-row { display:flex; flex-wrap:wrap; gap:8px; }
  .df-email input { background:var(--df-bg); border:1px solid var(--df-line); padding:9px 11px; min-width:0; flex:1 1 12ch; border-radius:var(--df-radius); }
  .df-dialog { position:fixed; inset:0 0 0 auto; margin:0 0 0 auto; min-width:0; width:min(540px,100%); max-width:100%;
    height:100dvh; max-height:100dvh; padding:clamp(20px,3.5vw,50px); background:var(--df-surface); color:var(--df-ink); border:0; border-left:1px solid var(--df-line); overflow:auto; }
  .df-dialog:not([open]) { display:none; }
  .df-dialog::backdrop { background:rgb(4 10 16 / .65); }
  .df-dialog-head { display:flex; align-items:center; justify-content:space-between; gap:15px; margin-bottom:25px; }
  .df-dialog h2 { font-size:clamp(34px,4vw,56px); margin-bottom:1.1rem; }
  .df-dialog h3 { font-size:22px; }
  .df-dialog article { display:grid; gap:1rem; }
  .df-dialog article p { color:var(--df-muted); }
  .df-lab-image { display:block; width:100%; height:clamp(108px,17vh,170px); border-radius:var(--df-radius); }
  .df-presets button { min-height:32px; font-size:12px; }
  .df-sliders label { display:grid; grid-template-columns:7em minmax(0,1fr) 4.3em; align-items:center; gap:8px; font-size:13px; padding:7px 0; }
  .df-sliders input { accent-color:var(--df-accent); min-width:0; width:100%; }
  .df-sliders output { text-align:right; color:var(--df-muted); font-family:var(--df-mono); }
  .df-lab-renderer { display:flex; align-items:center; justify-content:space-between; gap:8px; border-block:1px solid var(--df-line); padding:11px 0; margin:12px 0 22px; }
  .df-lab-nav { gap:4px 16px; }
  .df-lab-nav a { text-decoration:underline; text-underline-offset:3px; }
  .df-toast:not(:empty) { position:fixed; right:var(--df-gutter); bottom:20px; z-index:3; max-width:calc(100% - 32px); border:1px solid var(--df-line); padding:12px 16px; background:var(--df-raised); color:var(--df-ink); border-radius:var(--df-radius); }
  .df-stage[data-layout="matrix"] { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
  .df-stage[data-layout="matrix"] > :is(.df-cover,.df-statement,.df-portfolio,.df-network) { grid-column:1/-1; }
  .df-stage[data-layout="matrix"] :is(.df-builder-grid,.df-approach-grid) { grid-template-columns:1fr; }
  .df-stage[data-layout="compact"] .df-section { width:min(1120px,calc(100% - 2 * var(--df-gutter))); margin-inline:auto; padding-block:36px; }
  .df-stage[data-layout="compact"] .df-statement { min-height:240px; }
  @media (max-width:860px) {
    .df-wall { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .df-exhibit { grid-template-columns:1fr; }
    .df-proxy { width:min(100%,220px); justify-self:center; }
  }
  @media (max-width:760px) {
    .df-cover { padding-inline:clamp(18px,10vw,76px) 14px; }
    .df-hero-card { min-height:clamp(270px,38svh,374px); }
  }
  @media (max-width:620px) {
    .df-layouts button { padding:3px 7px; }
    .df-hero-card { padding:20px; }
    .df-site h1 { font-size:clamp(34px,10.75vw,61px); }
    .df-statement-copy { margin-left:0; max-width:92%; }
    .df-count { width:100%; margin:3px 0 0; }
    .df-builder-grid, .df-approach-grid, .df-network-grid, .df-insights { grid-template-columns:1fr; }
    .df-exhibit { grid-template-columns:1fr 1fr; }
    .df-quotes { margin-top:.5rem; }
    .df-stage[data-layout="matrix"] { grid-template-columns:1fr; }
    .df-stage[data-layout="matrix"] .df-wall { gap:8px; }
  }
  @media (prefers-reduced-motion:reduce) {
    .df-site *, .df-site *::before, .df-site *::after { animation-duration:0s; transition-duration:0s; scroll-behavior:auto; }
  }
  .df-site[data-reduced-motion="true"] * { animation-duration:0s; transition-duration:0s; scroll-behavior:auto; }
}
`;
