import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { AMIE_THEME_CSS } from './amie-theme.js';

export const AMIE_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .am-workspace, .am-workspace *, .am-workspace *::before, .am-workspace *::after { box-sizing: border-box; }
  .am-workspace :where(h1, h2, h3, p, ul, ol) { margin: 0; }
  .am-workspace :where(ul, ol) { list-style: none; padding: 0; }
  .am-workspace :where(button, select, input, textarea) { color: inherit; font: inherit; }
  .am-workspace :where(button, select, summary) { cursor: pointer; }
}
${AMIE_THEME_CSS}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .am-workspace {
    --kw-bg: var(--am-surface);
    --kw-surface: var(--am-surface);
    --kw-border: var(--am-line);
    --kw-ink: var(--am-ink);
    --kw-font-sans: var(--am-font-sans);
    --kw-font-mono: var(--am-font-mono);
    --kw-shadow-sm: none;
    --kw-dock-active-bg: var(--am-primary);
    --kw-dock-active-ink: var(--am-on-primary);
    --kw-dock-active-border: var(--am-primary);
    --kw-dock-hover-bg: var(--am-inset);
    --kw-dock-focus-ring: var(--am-accent);
    --kw-dock-dur: var(--am-duration);
    position: relative;
    display: grid;
    grid-template-columns: var(--am-rail) minmax(0, 1fr);
    align-items: start;
    color: var(--am-ink);
    background: var(--am-bg);
    font: 400 14px/1.5 var(--am-font-sans);
    overflow-wrap: anywhere;
  }
  .am-workspace[data-theme=light][data-palette=coral-paper] {
    background-image: radial-gradient(circle at 85% 90px, rgb(244 63 94 / .08), transparent 48%);
  }
  .am-workspace [hidden] { display: none; }
  .am-skip { position: absolute; inset: 2px auto auto 10px; z-index: 6; transform: translateY(-150%); padding: 8px 12px; background: var(--am-surface); color: var(--am-ink); }
  .am-skip:focus { transform: none; }
  .am-workspace .am-rail {
    --kw-dock-w-collapsed: var(--am-rail);
    --kw-dock-bg: var(--am-tint);
    --kw-dock-low-gpu-bg: var(--am-tint);
    --kw-dock-shadow: none;
    --kw-dock-backplate-bg: transparent;
    --kw-dock-tip-bg: var(--am-ink);
    --kw-dock-tip-ink: var(--am-surface);
    position: sticky;
    top: 0;
    z-index: 3;
    height: 100dvh;
    min-height: 320px;
    align-items: center;
    justify-content: space-between;
    padding: 16px 10px 32px;
    border-width: 0 1px 0 0;
    border-radius: 0;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .am-rail::after { content: ''; height: 0; }
  .am-brand { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 14px; color: var(--am-on-primary); background-color: var(--am-primary); background-image: linear-gradient(135deg, transparent, rgb(0 0 0 / .08)); font-weight: 800; font-size: 16px; }
  .am-workspace[data-theme=light][data-palette=coral-paper] .am-brand { background-color: #f43f5e; background-image: linear-gradient(135deg, transparent, #fb7185); color: var(--am-ink); }
  .am-rail .kw-rg-dock-nav { overflow: visible; }
  .am-rail .kw-rg-dock-group { gap: 11px; }
  .am-rail .kw-rg-dock-route { width: 44px; height: 44px; min-width: 0; padding: 0; border-radius: 13px; border-color: var(--am-line); background: var(--am-surface); color: var(--am-muted); font-size: 11.5px; font-weight: 700; }
  .am-rail .kw-rg-dock-icon { width: auto; flex-basis: auto; }
  .am-rail .kw-rg-dock-route[aria-current=page] { color: var(--am-on-primary); background: var(--am-primary); border-color: var(--am-primary); }

  .am-stage, .am-appearance { width: min(calc(100% - 52px), 1200px); margin-inline: auto; }
  .am-stage {
    display: grid;
    align-content: start;
    min-width: 0;
    min-height: 100dvh;
    padding-block: 18px 36px;
    gap: var(--am-gap);
    grid-template-columns: minmax(0, 1.35fr) minmax(0, .9fr);
    grid-template-areas: "head head" "hero hero" "notes ask" "schedule schedule";
  }
  .am-stage[data-layout=planner] { grid-template-columns: minmax(0, .9fr) minmax(0, 1.35fr); grid-template-areas: "head head" "hero hero" "ask schedule" "notes schedule"; }
  .am-stage[data-layout=compact] { grid-template-areas: "head head" "hero hero" "schedule notes" "schedule ask"; }
  .am-stage[data-route=week] { grid-template-areas: "head head" "schedule ask"; }
  .am-stage[data-route=week][data-layout=planner] { grid-template-areas: "head head" "ask schedule"; }
  .am-stage:is([data-route=faq],[data-route=onboarding]) { grid-template-columns: minmax(0, 1fr); grid-template-areas: "head"; }
  .am-topbar { grid-area: head; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--am-gap); padding: 12px 16px; min-height: 71px; }
  .am-topbar, .am-card, .am-dialog { border: 1px solid var(--am-line); border-radius: var(--am-radius); background: var(--am-surface); }
  .am-heading h1 { font-size: 16px; }
  .am-heading p { color: var(--am-muted); font-size: 12px; }
  .am-routes, .am-top-actions, .am-filters, .am-schedule-filters, .am-prompts { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .am-top-actions { gap: 8px; }
  .am-workspace :where(button) { padding: 6px 13px; border: 1px solid var(--am-line); border-radius: 999px; color: var(--am-ink); background: var(--am-surface); font: 600 12.5px/1.25 var(--am-font-sans); transition: border-color var(--am-duration) var(--am-ease); }
  .am-workspace :where(button):hover { border-color: var(--am-accent); }
  .am-workspace .am-primary, .am-filters button[aria-pressed=true] { color: var(--am-on-primary); background: var(--am-primary); border-color: var(--am-primary); }
  .am-routes button { padding: 5px 12px; color: var(--am-muted); background: var(--am-tint); }
  .am-routes button[aria-current=page] { color: var(--am-surface); background: var(--am-ink); border-color: var(--am-ink); }

  .am-hero { grid-area: hero; }
  .am-hero h2 { max-width: 720px; margin-top: 8px; font: 700 clamp(28px, 3vw, 40px)/1.1 var(--am-font-display); letter-spacing: -.025em; }
  .am-runtime { display: inline-block; padding: 3px 10px; border-radius: 999px; color: var(--am-accent); background: color-mix(in srgb, var(--am-primary) 12%, var(--am-surface)); font: 700 11.5px/1.5 var(--am-font-mono); }
  .am-notes { grid-area: notes; }
  .am-assistant { grid-area: ask; }
  .am-schedule { grid-area: schedule; }
  .am-card { min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 16px; }
  .am-transcript, .am-capsule { height: 100%; }
  .am-card-head, .am-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
  .am-card h2 { font-size: 14px; }
  .am-transcript-lines { display: grid; gap: 8px; }
  .am-stage .am-line { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 37px; padding: 9px 12px; border-radius: 12px; background: var(--am-tint); text-align: left; font-size: 13px; font-weight: 400; }
  .am-line time { color: var(--am-accent); font: 700 11.5px var(--am-font-mono); white-space: nowrap; }
  .am-line[aria-pressed=true] { transform: translateX(4px); border-color: var(--am-primary); background: color-mix(in srgb, var(--am-primary) 10%, var(--am-surface)); }
  .am-line-add { margin-inline-start: auto; color: var(--am-muted); font: 400 10px var(--am-font-mono); white-space: nowrap; }
  .am-ask-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--am-primary); }
  .am-reply { padding: 12px 14px; border: 1px solid var(--am-line); border-radius: 14px; background: var(--am-tint); font-size: 13px; }
  .am-prompts { margin-top: 10px; }
  .am-marquee { overflow: hidden; white-space: nowrap; padding: 8px 12px; border-radius: 10px; background: var(--am-tint); color: var(--am-muted); font: 400 10px/1.6 var(--am-font-mono); letter-spacing: .14em; }

  .am-filters button { padding: 4px 11px; color: var(--am-muted); background: var(--am-tint); font-weight: 400; font-size: 12px; }
  .am-blocks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  .am-blocks li, .am-schedule-faq { display: flex; flex-direction: column; gap: 5px; min-width: 0; padding: 12px; border: 1px solid var(--am-line); border-radius: 12px; background: var(--am-tint); }
  .am-blocks h3 { font-size: 13.5px; }
  .am-block-day { color: var(--am-muted); font: 650 11px/1.6 var(--am-font-mono); }
  .am-blocks li[data-category=Focus] .am-block-day { color: var(--am-positive); }
  .am-blocks li[data-category="Deep Work"] .am-block-day { color: var(--am-secondary); }
  .am-block-meta { color: var(--am-muted); font-size: 12px; }
  .am-schedule-faq { display: block; padding: 10px 14px; font-size: 13px; }
  .am-schedule-faq p { margin-top: 8px; color: var(--am-muted); }
  .am-reel { position: absolute; z-index: 4; top: calc(100dvh - 30px); left: calc(var(--am-rail) / 2); transform: translateX(-50%); }
  .am-reel [data-glyph-value], .am-reel [data-glyph-value] > div { padding: 0 !important; border: 0 !important; min-height: 0 !important; background: transparent !important; }
  .am-reel [data-glyph-value] { zoom: .5; }
  .am-reel [data-glyph-value] > header { display: none !important; }
  .am-reel .kw-egr-readout { color: var(--am-accent) !important; }
  .am-guide { max-width: 900px; }
  .am-guide :is(li, details) { padding: 12px 0; border-top: 1px solid var(--am-line); }
  .am-guide label { display: flex; align-items: center; gap: 8px; }
  .am-guide label span { color: var(--am-accent); font: 600 12px var(--am-font-mono); }
  .am-guide details p { margin-top: 8px; color: var(--am-muted); }

  .am-appearance, .am-layouts, .am-palettes { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .am-appearance { grid-column: 2; justify-content: flex-end; gap: 8px; padding: 12px 0 16px; color: var(--am-muted); }
  .am-appearance button { display: grid; place-items: center; width: 30px; height: 30px; padding: 3px; color: inherit; }
  .am-appearance button[aria-pressed=true] { color: var(--am-accent); border-color: var(--am-accent); background: var(--am-tint); }
  .am-palettes { gap: 0; }
  .am-palettes button { width: 26px; height: 26px; border-color: transparent; background: transparent; }
  .am-palettes i { width: 13px; height: 13px; border-radius: 50%; }

  .am-dialog { width: min(430px, calc(100% - 28px)); max-height: 88vh; padding: 20px; color: var(--am-ink); font: inherit; }
  .am-dialog::backdrop { background-color: rgb(19 18 20 / .45); }
  .am-dialog h2 { font-size: 16px; }
  .am-dialog form { display: grid; gap: 13px; margin-top: 16px; }
  .am-dialog label { display: grid; gap: 5px; min-width: 0; color: var(--am-muted); font-size: 13px; font-weight: 650; }
  .am-dialog :is(input, select) { width: 100%; min-width: 0; padding: 9px; border: 1px solid var(--am-line); border-radius: 8px; background: var(--am-inset); color: var(--am-ink); }
  .am-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .am-toast { position: fixed; z-index: 5; inset: auto 18px 18px auto; max-width: calc(100% - 36px); border-radius: 7px; background: var(--am-surface); color: var(--am-ink); }
  .am-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--am-line); box-shadow: 0 4px 15px #0002; }

  @media (max-width: 940px) {
    .am-stage[data-layout] { grid-template-columns: minmax(0, 1fr); grid-template-areas: "head" "hero" "notes" "ask" "schedule"; }
    .am-stage[data-layout=planner] { grid-template-areas: "head" "hero" "schedule" "notes" "ask"; }
    .am-stage[data-layout=compact] { grid-template-areas: "head" "hero" "ask" "schedule" "notes"; }
    .am-stage[data-route=week][data-layout] { grid-template-areas: "head" "schedule" "ask"; }
    .am-stage:is([data-route=faq],[data-route=onboarding])[data-layout] { grid-template-areas: "head"; }
    .am-blocks { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 740px) {
    .am-workspace { grid-template-columns: minmax(0, 1fr); }
    .am-workspace .am-rail { position: static; width: auto; justify-self: stretch; height: auto; min-height: 0; flex-flow: row nowrap; padding: 10px 14px; gap: 10px; border-width: 0 0 1px; }
    .am-rail::after { display: none; }
    .am-rail .kw-rg-dock-nav { flex: 0 1 auto; }
    .am-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
    .am-rail .kw-rg-dock-route { width: 44px; height: 38px; }
    .am-stage, .am-appearance { width: calc(100% - 28px); }
    .am-stage { padding-top: 12px; gap: 12px; }
    .am-appearance { grid-column: 1; }
    .am-reel { position: static; transform: none; align-self: flex-end; }
  }
  @media (max-width: 500px) {
    .am-line-add { display: none; }
    .am-stage .am-line[aria-pressed=true] { transform: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .am-workspace *, .am-workspace *::before, .am-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
  .am-workspace[data-reduced-motion=true] *, .am-workspace[data-reduced-motion=true] *::before, .am-workspace[data-reduced-motion=true] *::after { animation: none; transition: none; }
  .am-workspace[data-low-gpu=true] .am-toast { box-shadow: none; }
}
@layer locked-eu-guard {
  .am-workspace [data-kaiwu-active=true] { outline: 2px solid var(--am-accent); outline-offset: -2px; }
  .am-workspace :is(button, a, input, select, summary):focus-visible { outline: 2px solid var(--am-accent); outline-offset: 2px; }
}
`;
