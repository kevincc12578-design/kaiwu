import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { AMIE_THEME_CSS } from './amie-theme.js';

export const AMIE_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .am-workspace, .am-workspace *, .am-workspace *::before, .am-workspace *::after { box-sizing: border-box; }
  .am-workspace :where(h1, h2, h3, p, ul, ol, figure, blockquote) { margin: 0; }
  .am-workspace :where(ul, ol) { list-style: none; padding: 0; }
  .am-workspace :where(button, select, input, textarea) { color: inherit; font: inherit; }
  .am-workspace :where(button, select, summary, input[type=range]) { cursor: pointer; }
}

${AMIE_THEME_CSS}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .am-workspace {
    --kw-bg: var(--am-inset);
    --kw-surface: var(--am-surface);
    --kw-surface-elevated: var(--am-tint);
    --kw-border: var(--am-line);
    --kw-ink: var(--am-ink);
    --kw-ink-muted: var(--am-muted);
    --kw-accent: var(--am-primary);
    --kw-accent-ink: var(--am-on-primary);
    --kw-font-sans: var(--am-font-sans);
    --kw-font-mono: var(--am-font-mono);
    --kw-radius-sm: 4px;
    --kw-radius-md: 6px;
    --kw-radius-lg: var(--am-radius);
    --kw-shadow-sm: none;
    --kw-dock-active-bg: var(--am-tint);
    --kw-dock-active-ink: var(--am-accent);
    --kw-dock-active-border: var(--am-accent);
    --kw-dock-hover-bg: var(--am-inset);
    --kw-dock-focus-ring: var(--am-accent);
    --kw-dock-backplate-bg: var(--am-tint);
    --kw-dock-segment-bg: var(--am-inset);
    --kw-dock-dur: var(--am-duration);
    position: relative;
    display: grid;
    grid-template-columns: var(--am-rail) minmax(0, 1fr);
    align-items: start;
    align-content: start;
    gap: var(--am-gap);
    width: 100%;
    min-height: 100vh;
    padding: clamp(12px, 1.7vw, 26px);
    color: var(--am-ink);
    background-color: var(--am-bg);
    font: 450 14px/1.45 var(--am-font-sans);
    overflow-wrap: anywhere;
  }
  .am-workspace [hidden] { display: none; }
  .am-skip { position: absolute; inset: 2px auto auto 10px; z-index: 6; transform: translateY(-150%); padding: 8px 12px; background: var(--am-surface); color: var(--am-ink); }
  .am-skip:focus { transform: none; }
  .am-workspace .am-rail {
    --kw-dock-w-collapsed: var(--am-rail);
    --kw-dock-bg: var(--am-surface);
    --kw-dock-low-gpu-bg: var(--am-surface);
    --kw-dock-radius: var(--am-radius);
    --kw-dock-shadow: none;
    --kw-dock-tip-bg: var(--am-ink);
    --kw-dock-tip-ink: var(--am-surface);
    position: sticky; top: 14px; z-index: 3; align-items: stretch; gap: 16px;
    width: var(--am-rail); padding: 7px; backdrop-filter: none;
  }
  .am-brand { width: 38px; height: 38px; margin: 2px auto; display: grid; place-items: center; color: var(--am-on-primary); background-color: var(--am-primary); font: 700 23px/1 var(--am-font-display); }
  .am-rail .kw-rg-dock-route { min-width: 0; min-height: 42px; }
  .am-stage { min-width: 0; display: grid; align-content: start; align-items: stretch; gap: var(--am-gap); }
  .am-stage > *, .am-card-head > *, .am-workspace figure { min-width: 0; }
  .am-topbar {
    grid-area: head; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    min-height: 61px; padding: 7px 15px; color: var(--am-ink); background-color: var(--am-surface);
    border: 1px solid var(--am-line); border-radius: var(--am-radius);
  }
  .am-heading { flex: 1 1 auto; min-width: 0; }
  .am-heading h1 { font: 700 clamp(19px, 1.75vw, 26px)/1.08 var(--am-font-display); letter-spacing: -.045em; }
  .am-heading p, .am-workspace .am-caption { font-size: 12px; color: var(--am-muted); }
  .am-workspace .am-caption { font: 650 11px/1.4 var(--am-font-mono); letter-spacing: .075em; text-transform: uppercase; }
  .am-card-head, .am-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .am-appearance, .am-layouts, .am-palettes, .am-filters { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .am-appearance { gap: 9px; }
  .am-stage :where(button:not(.kw-rg-dock-segment)), .am-dialog button {
    min-height: 32px; padding: 6px 10px; max-width: 100%; border: 1px solid var(--am-line); border-radius: 6px;
    background-color: var(--am-inset); color: var(--am-ink); font: 600 12px/1.35 var(--am-font-sans);
    transition: border-color var(--am-duration) var(--am-ease);
  }
  .am-stage :where(button:not(:disabled)):hover, .am-dialog button:hover { border-color: var(--am-accent); }
  .am-workspace .am-primary { padding-inline: 14px; color: var(--am-on-primary); background-color: var(--am-primary); border-color: var(--am-primary); }
  .am-palettes button, .am-layouts button, .am-mode { display: grid; place-items: center; }
  .am-layouts { gap: 1px; }
  .am-layouts button, .am-mode { width: 30px; min-height: 30px; padding: 4px; background-color: transparent; }
  .am-layouts button[aria-pressed=true], .am-filters button[aria-pressed=true] { border-color: var(--am-accent); background: var(--am-tint); color: var(--am-accent); }
  .am-palettes { gap: 0; }
  .am-palettes button { width: 25px; min-height: 25px; padding: 4px; border: 1px solid transparent; border-radius: 50%; background: transparent; }
  .am-palettes button[aria-pressed=true] { border-color: var(--am-ink); }
  .am-palettes i { display: block; width: 13px; height: 13px; border-radius: 50%; }
  .am-workspace [data-glyph-value] > header > span:last-child { display: none; }
  .am-workspace [data-glyph-value] { min-width: 0; }
  .am-workspace h2 { font: 650 clamp(22px, 2.2vw, 33px)/1.12 var(--am-font-display); letter-spacing: -.045em; }
  .am-workspace h3 { font-size: 15px; line-height: 1.3; }
  .am-dialog { width: min(430px, calc(100% - 28px)); max-height: 88vh; padding: 22px; border: 1px solid var(--am-line); border-radius: var(--am-radius); background: var(--am-surface); color: var(--am-ink); font: inherit; }
  .am-dialog::backdrop { background-color: rgb(19 18 20 / .58); }
  .am-dialog form { display: grid; gap: 13px; margin-top: 20px; }
  .am-dialog label { display: grid; align-content: start; gap: 5px; min-width: 0; color: var(--am-muted); font-size: 13px; font-weight: 650; }
  .am-dialog :is(input, select, textarea) { display: block; width: 100%; min-width: 0; padding: 9px; border: 1px solid var(--am-line); border-radius: 5px; background: var(--am-inset); color: var(--am-ink); }
  .am-dialog textarea { resize: vertical; }
  .am-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .am-toast { position: fixed; z-index: 5; inset: auto 18px 18px auto; max-width: calc(100% - 36px); border-radius: 7px; background: var(--am-surface); color: var(--am-ink); }
  .am-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--am-line); box-shadow: 0 4px 15px #0002; }
  .am-workspace button:disabled { color: var(--am-muted); cursor: default; }
  @media (max-width: 1100px) {
    .am-topbar { flex-wrap: wrap; justify-content: flex-start; }
    .am-heading { flex: 1 1 190px; }
  }
  @media (max-width: 740px) {
    .am-workspace { grid-template-columns: minmax(0,1fr); gap: 9px; padding: 9px; }
    .am-workspace .am-rail { position: static; display: flex; width: 100%; flex-flow: row nowrap; align-items: center; padding: 3px 8px; gap: 12px; }
    .am-brand { width: 31px; height: 31px; }
    .am-rail .kw-rg-dock-nav { display: block; flex: 1 1 auto; overflow: visible; }
    .am-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); }
    .am-rail .kw-rg-dock-route { width: 100%; min-height: 35px; }
    .am-stage { gap: 10px; }
    .am-topbar { padding: 11px; gap: 8px; }
    .am-heading { flex-basis: 100%; }
    .am-appearance { flex-wrap: wrap; gap: 5px; }
  }

  .am-workspace { background-image: radial-gradient(ellipse at 65% -35%, var(--am-tint), transparent 64%); }
  .am-brand { border-radius: 13px; font: bold italic 32px/.9 Georgia, serif; }
  .am-topbar, .am-card { box-shadow: 0 3px 0 color-mix(in srgb, var(--am-line) 32%, transparent); }
  .am-stage {
    grid-template-columns: minmax(0, 1.75fr) minmax(265px, .88fr);
    grid-template-areas: "head head" "notes ask" "schedule schedule";
  }
  .am-stage[data-layout=planner] { grid-template-columns: minmax(270px, .9fr) minmax(0, 1.65fr); grid-template-areas: "head head" "ask schedule" "notes schedule"; }
  .am-stage[data-layout=compact] { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); grid-template-areas: "head head" "schedule notes" "schedule ask"; }
  .am-stage[data-route=week] { grid-template-areas: "head head" "schedule ask"; }
  .am-stage[data-route=week][data-layout=planner] { grid-template-areas: "head head" "ask schedule"; }
  .am-stage:is([data-route=faq],[data-route=onboarding]) { grid-template-columns: minmax(0, 1fr); grid-template-areas: "head"; }
  .am-notes { grid-area: notes; }
  .am-assistant { grid-area: ask; }
  .am-schedule { grid-area: schedule; }
  .am-card { min-width: 0; padding: clamp(17px, 2vw, 29px); border: 1px solid var(--am-line); border-radius: var(--am-radius); background-color: var(--am-surface); }
  .am-transcript, .am-capsule { height: 100%; }
  .am-card h2 { margin-block: 5px 12px; }
  .am-transcript h2 { font-size: clamp(28px, 3.1vw, 48px); }
  .am-runtime { padding: 3px 9px; border: 1px solid var(--am-line); border-radius: 30px; color: var(--am-accent); font: 650 11px var(--am-font-mono); }
  .am-tape { display: grid; grid-template-columns: 14fr 17fr 16fr; margin: 15px 0; }
  .am-tape span { border-inline-end: 1px solid var(--am-line); padding-top: 13px; text-align: right; color: var(--am-muted); font: 10px/1 var(--am-font-mono); background: repeating-linear-gradient(90deg,var(--am-line) 0 1px,transparent 1px 6px) top left / 100% 8px no-repeat; }
  .am-tape span[data-current=true] { color: var(--am-accent); background-image: repeating-linear-gradient(90deg,var(--am-accent) 0 2px,transparent 2px 6px); }
  .am-transcript-lines { display: grid; gap: 6px; }
  .am-stage .am-line { display: grid; grid-template-columns: 45px minmax(0,1fr) 24px; align-items: center; gap: 9px; width: 100%; min-height: 48px; padding: 9px 11px; border-radius: 9px; border-color: transparent; background-color: var(--am-inset); text-align: left; font-size: 14px; font-weight: 500; }
  .am-line time { font: 650 11px var(--am-font-mono); color: var(--am-muted); }
  .am-stage .am-line[aria-pressed=true] { border-color: var(--am-accent); background-color: var(--am-tint); }
  .am-line[aria-pressed=true] time, .am-line-add { color: var(--am-accent); }
  .am-line-add { text-align: center; font-size: 18px; }
  .am-stage .am-advance { margin-block-start: 12px; background-color: var(--am-surface); }
  .am-stage .am-advance span { margin-left: 6px; }
  .am-capsule { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; background-color: var(--am-tint); }
  .am-capsule-mark { width: clamp(56px, 7vw, 90px); height: 66px; color: var(--am-accent); }
  .am-capsule h2 { font-size: clamp(23px, 2.6vw, 38px); max-width: 12ch; }
  .am-capsule p { color: var(--am-muted); max-width: 36ch; margin: 2px 0 17px; }
  .am-stage .am-capsule-toggle { border-radius: 30px; min-width: 102px; color: var(--am-accent); background-color: var(--am-surface); border-color: var(--am-accent); }
  .am-capsule-toggle span { margin-left: 12px; }
  .am-prompts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .am-schedule-intro { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
  .am-schedule-intro h2 { margin-bottom: 3px; }
  .am-schedule-intro p, .am-guide > p { color: var(--am-muted); }
  .am-reel { flex: 0 0 136px; max-width: 40%; }
  .am-reel [data-glyph-value] { --kw-border: transparent; --kw-bg: var(--am-tint); }
  .am-toolbar { margin: 12px 0; padding-top: 12px; border-top: 1px solid var(--am-line); }
  .am-filters button { border-radius: 24px; }
  .am-blocks { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 10px; }
  .am-blocks li { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; min-height: 112px; padding: 12px; border: 1px solid var(--am-line); border-top: 3px solid var(--am-accent); border-radius: 9px; background-color: var(--am-inset); }
  .am-blocks li[data-category="Focus"] { border-top-color: var(--am-positive); }
  .am-blocks li[data-category="Deep Work"] { border-top-color: var(--am-secondary); }
  .am-block-day, .am-block-meta { color: var(--am-muted); font: 600 11px/1.4 var(--am-font-mono); }
  .am-block-meta { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .am-block-meta strong { color: var(--am-ink); }
  .am-guide { max-width: 900px; }
  .am-guide :is(li, details) { padding: 12px 0; border-top: 1px solid var(--am-line); }
  .am-guide ol { margin-top: 14px; }
  .am-guide label { display: flex; align-items: center; gap: 8px; }
  .am-guide label span { color: var(--am-accent); font: 600 12px var(--am-font-mono); }
  .am-guide details p { margin-top: 8px; color: var(--am-muted); }
  @media (max-width: 940px) {
    .am-stage[data-layout] { grid-template-columns: minmax(0,1fr); grid-template-areas: "head" "notes" "ask" "schedule"; }
    .am-stage[data-layout=planner] { grid-template-areas: "head" "schedule" "notes" "ask"; }
    .am-stage[data-layout=compact] { grid-template-areas: "head" "ask" "schedule" "notes"; }
    .am-stage[data-route=week][data-layout] { grid-template-areas: "head" "schedule" "ask"; }
    .am-stage:is([data-route=faq],[data-route=onboarding])[data-layout] { grid-template-areas: "head"; }
    .am-capsule { display: block; }
    .am-capsule-mark { float: right; width: 58px; height: 42px; }
    .am-capsule h2 { max-width: none; }
    .am-capsule p { max-width: 52ch; }
  }
  @media (max-width: 500px) {
    .am-card { padding: 15px; }
    .am-schedule-intro { gap: 4px; }
    .am-reel { flex-basis: 111px; }
    .am-stage .am-line { grid-template-columns: 36px minmax(0,1fr) 14px; gap: 6px; font-size: 13px; }
    .am-blocks { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }

  @media (prefers-reduced-motion: reduce) {
    .am-workspace *, .am-workspace *::before, .am-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
  .am-workspace[data-reduced-motion=true] *, .am-workspace[data-reduced-motion=true] *::before, .am-workspace[data-reduced-motion=true] *::after { animation: none; transition: none; }
  .am-workspace[data-low-gpu=true] { background-image: none; }
  .am-workspace[data-low-gpu=true] .am-rail, .am-workspace[data-low-gpu=true] .am-toast { box-shadow: none; }
}
@layer locked-eu-guard {
  .am-workspace [data-kaiwu-active=true] { outline: 2px solid var(--am-accent); outline-offset: -2px; }
  .am-workspace :is(button, a, input, select, textarea, summary):focus-visible { outline: 2px solid var(--am-accent); outline-offset: 2px; }
}
`;
