import { renderFrozenSkinsCss, type RenderFrozenSkinsCssOptions } from '@kaiwu/theme-engine';

export const EU3_BASELINE_STYLE_ID = 'kaiwu-eu3-baseline-styles' as const;

/**
 * EU-First 基线组件隔离样式表（全量 .kwb-* 前缀 + @layer kaiwu-baseline，100% 消费 --kw-* Token）。
 * 纯字符串常量导出，兼容 SSR、Vite 浏览器打包与 @kaiwu/compiler 单文件 HTML 直出（0 node:fs 依赖）。
 */
export const EU3_BASELINE_CSS: string = `/*
 * 开物 v3.7 EU-First 原版基线组件样式表（@kaiwu/registry/eu3-baseline）
 * 铁律：
 * 1. 全量类名前缀 .kwb-* 并裹入 @layer kaiwu-baseline，与工作台 .kwb-* 零碰撞（红线 R7）。
 * 2. 100% 只消费 @kaiwu/theme-engine 的 --kw-* 变量，0 硬编码色值、0 强制覆盖标记、0 暗色媒体查询。
 * 3. 仅允许合成友好动效属性，0 transition: all、0 width/height/top/left 过渡。
 */

@layer kaiwu-baseline {
  *, *::before, *::after { box-sizing: border-box; }

  html, body, #root {
    height: 100%;
    margin: 0;
    padding: 0;
    max-width: 100%;
    overflow-x: clip;
    background-color: var(--kw-bg);
    color: var(--kw-ink);
    font-family: var(--kw-font-sans);
    font-size: var(--kw-text-base);
    line-height: var(--kw-leading-normal);
    font-feature-settings: "cv02", "cv03", "cv04", "cv11";
    text-rendering: optimizeLegibility;
    -webkit-font-smoothing: antialiased;
  }

  button, input, select, textarea { font-family: inherit; font-size: inherit; color: inherit; }
  :focus-visible { outline: 2px solid var(--kw-focus-guide); outline-offset: 2px; }

  .kwb-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .kwb-mono { font-family: var(--kw-font-mono); font-variant-numeric: tabular-nums; }
  .kwb-muted { color: var(--kw-ink-muted); }
  .kwb-subtle { color: var(--kw-ink-subtle); }

  .kwb-stack { display: flex; flex-direction: column; gap: var(--kw-space-4); min-width: 0; }
  .kwb-stack--sm { gap: var(--kw-space-2); }
  .kwb-stack--lg { gap: var(--kw-space-6); }
  .kwb-inline-row { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-2); min-width: 0; }
  .kwb-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--kw-space-4); min-width: 0; }
  .kwb-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--kw-space-4); min-width: 0; }

  /* L1 AppShell 锁死骨架 */
  .kwb-assembly-root { width: 100%; height: 100%; min-width: 0; }

  .kwb-shell {
    display: grid;
    grid-template-rows: var(--kw-topbar-h) minmax(0, 1fr);
    height: 100vh;
    width: 100%;
    max-width: 100%;
    overflow: hidden;
    background-color: var(--kw-bg);
    color: var(--kw-ink);
  }

  .kwb-topbar {
    position: relative;
    z-index: var(--kw-z-topbar);
    height: var(--kw-topbar-h);
    min-height: var(--kw-topbar-h);
    max-height: var(--kw-topbar-h);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--kw-space-3);
    padding: 0 max(var(--kw-space-6), calc((100% - var(--kw-content-max-w)) / 2 + var(--kw-space-6)));
    background-color: var(--kw-surface-elevated);
    border-bottom: 1px solid var(--kw-border-subtle);
    white-space: nowrap;
  }

  .kwb-topbar-left, .kwb-topbar-center, .kwb-topbar-right {
    display: flex;
    align-items: center;
    gap: var(--kw-space-2);
    min-width: 0;
  }
  .kwb-topbar-left { flex: 0 1 auto; overflow: hidden; }
  .kwb-topbar-center { flex: 1 1 auto; justify-content: center; overflow: hidden; }
  .kwb-topbar-right { flex: 0 0 auto; }

  .kwb-brand {
    display: inline-flex;
    align-items: center;
    gap: var(--kw-space-2);
    font-size: var(--kw-text-base);
    font-weight: 650;
    letter-spacing: -0.015em;
    color: var(--kw-ink);
    min-width: 0;
  }

  .kwb-brand-mark, .kwb-nav-icon, .kwb-btn-icon, .kwb-empty-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .kwb-brand-mark {
    width: 22px;
    height: 22px;
    border-radius: var(--kw-radius-sm);
    background-color: var(--kw-accent);
    color: var(--kw-accent-ink);
    font-family: var(--kw-font-mono);
    font-size: var(--kw-text-xs);
    font-weight: 700;
  }

  .kwb-brand-name { overflow: hidden; text-overflow: ellipsis; }

  .kwb-brand-symbol { display: inline-flex; color: var(--kw-accent); flex-shrink: 0; }
  .kwb-brand-tag { display: inline-flex; gap: var(--kw-space-3); align-items: center; color: var(--kw-ink-muted); font-weight: 450; }
  .kwb-brand-tag::before { content: ""; width: 1px; height: 14px; background: var(--kw-border); transform: rotate(18deg); }
  .kwb-palette { position: relative; }
  .kwb-skin-picker {
    position: absolute;
    top: calc(100% + var(--kw-space-2));
    right: 0;
    display: grid;
    min-width: 164px;
    padding: var(--kw-space-1);
    border-radius: var(--kw-radius-md);
    border: 1px solid var(--kw-border);
    background-color: var(--kw-surface);
    box-shadow: var(--kw-shadow-md);
  }
  .kwb-skin-btn {
    display: flex;
    align-items: center;
    gap: var(--kw-space-3);
    padding: 0 var(--kw-space-3);
    min-height: 36px;
    background: transparent;
    border: 0;
    border-radius: var(--kw-radius-sm);
    font-size: var(--kw-text-base);
    color: var(--kw-ink);
    cursor: pointer;
    transition: background-color var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-skin-btn:hover, .kwb-skin-btn--active { background-color: var(--kw-surface-elevated); }
  .kwb-skin-btn svg { margin-left: auto; }
  .kwb-skin-picker-dot { width: 10px; height: 10px; border-radius: var(--kw-radius-pill); flex-shrink: 0; }
  .kwb-skin-picker-dot[data-skin-swatch="kaiwu-paper"] { background-color: var(--kw-swatch-kaiwu-paper); }
  .kwb-skin-picker-dot[data-skin-swatch="linear-obsidian"] { background-color: var(--kw-swatch-linear-obsidian); }
  .kwb-skin-picker-dot[data-skin-swatch="daylight-ink"] { background-color: var(--kw-swatch-daylight-ink); }

  .kwb-shell-body {
    position: relative;
    display: grid;
    grid-template-columns: var(--kw-sidebar-w) minmax(0, 1fr);
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }
  .kwb-shell-body--collapsed { grid-template-columns: var(--kw-sidebar-collapsed-w) minmax(0, 1fr); }
  .kwb-shell-body--no-sidebar { grid-template-columns: minmax(0, 1fr); }

  .kwb-sidebar {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background-color: var(--kw-surface);
    border-right: 1px solid var(--kw-border);
    overflow-y: auto;
    overflow-x: hidden;
  }

  .kwb-main {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    overflow-x: clip;
    background-color: var(--kw-bg);
    overscroll-behavior: contain;
  }

  .kwb-main-inner {
    width: 100%;
    max-width: var(--kw-content-max-w);
    margin: 0 auto;
    padding: var(--kw-space-6);
    display: flex;
    flex-direction: column;
    gap: var(--kw-space-5);
    min-width: 0;
  }

  .kwb-mobile-backdrop, .kwb-drawer-backdrop {
    position: fixed;
    background-color: var(--kw-backdrop);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--kw-duration-base) var(--kw-ease-standard);
  }
  .kwb-mobile-backdrop { inset: var(--kw-topbar-h) 0 0 0; z-index: calc(var(--kw-z-drawer) - 5); }
  .kwb-drawer-backdrop { inset: 0; z-index: var(--kw-z-drawer); }
  .kwb-mobile-backdrop--visible, .kwb-drawer-backdrop--open { opacity: 1; pointer-events: auto; }

  .kwb-toast-slot {
    position: fixed;
    right: var(--kw-space-5);
    bottom: var(--kw-space-5);
    z-index: var(--kw-z-toast);
    display: flex;
    flex-direction: column;
    gap: var(--kw-space-2);
    max-width: min(400px, calc(100vw - var(--kw-space-6)));
    pointer-events: none;
  }

  /* 1. NavRail */
  .kwb-nav-rail { display: flex; flex-direction: column; gap: var(--kw-space-4); padding: var(--kw-space-3); height: 100%; min-height: 0; }
  .kwb-nav-groups { display: flex; flex-direction: column; gap: var(--kw-space-4); flex: 1 1 auto; }
  .kwb-nav-group { display: flex; flex-direction: column; gap: 2px; }

  .kwb-nav-group-label {
    padding: var(--kw-space-1) var(--kw-space-2);
    font-size: var(--kw-text-xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--kw-ink-subtle);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .kwb-nav-rail--collapsed .kwb-nav-group-label { text-align: center; padding-inline: 0; }

  .kwb-nav-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--kw-space-2);
    width: 100%;
    padding: var(--kw-space-2) var(--kw-space-3);
    border: 1px solid transparent;
    border-radius: var(--kw-radius-sm);
    background-color: transparent;
    color: var(--kw-ink-muted);
    font-size: var(--kw-text-base);
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--kw-duration-fast) var(--kw-ease-standard),
      color var(--kw-duration-fast) var(--kw-ease-standard),
      border-color var(--kw-duration-fast) var(--kw-ease-standard),
      transform var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-nav-item:hover:not(:disabled) { background-color: var(--kw-surface-elevated); color: var(--kw-ink); }
  .kwb-nav-item--active, .kwb-nav-item--active:hover:not(:disabled) {
    background-color: var(--kw-accent-soft);
    border-color: var(--kw-accent-border);
    color: var(--kw-accent-soft-ink);
    font-weight: 600;
  }
  .kwb-nav-item--active::before {
    content: "";
    position: absolute;
    left: -1px;
    top: 6px;
    bottom: 6px;
    width: 3px;
    border-radius: var(--kw-radius-pill);
    background-color: var(--kw-accent);
  }
  .kwb-nav-rail--collapsed .kwb-nav-item { justify-content: center; padding: var(--kw-space-2); }
  .kwb-nav-icon { width: 18px; height: 18px; }
  .kwb-nav-label { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .kwb-nav-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    border-radius: var(--kw-radius-pill);
    background-color: var(--kw-surface-subtle);
    color: var(--kw-ink-muted);
    font-family: var(--kw-font-mono);
    font-size: var(--kw-text-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }
  .kwb-nav-item--active .kwb-nav-badge { background-color: var(--kw-accent); color: var(--kw-accent-ink); }
  .kwb-nav-lock-icon { color: var(--kw-lock-ink); flex-shrink: 0; }
  .kwb-nav-footer { margin-top: auto; padding-top: var(--kw-space-3); border-top: 1px solid var(--kw-border-subtle); }

  /* 2. PageHeader */
  .kwb-page-header { display: flex; flex-direction: column; gap: var(--kw-space-2); min-width: 0; }
  .kwb-breadcrumbs { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-1); margin: 0; padding: 0; list-style: none; font-size: var(--kw-text-sm); color: var(--kw-ink-subtle); }
  .kwb-breadcrumb-item { display: inline-flex; align-items: center; gap: var(--kw-space-1); }
  .kwb-breadcrumb-link { border: 0; padding: 0; background-color: transparent; color: var(--kw-ink-muted); cursor: pointer; transition: color var(--kw-duration-fast) var(--kw-ease-standard); }
  .kwb-breadcrumb-link:hover { color: var(--kw-ink); }
  .kwb-breadcrumb-current { color: var(--kw-ink); font-weight: 500; }
  .kwb-page-header-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--kw-space-4); min-width: 0; }
  .kwb-page-title-group { display: flex; flex-direction: column; gap: var(--kw-space-1); min-width: 0; flex: 1 1 210px; }
  .kwb-page-title-line { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-3); }
  .kwb-page-title { margin: 0; font-size: var(--kw-text-xl); font-weight: 700; line-height: var(--kw-leading-tight); letter-spacing: -0.02em; color: var(--kw-ink); }
  .kwb-page-subtitle { margin: 0; font-size: var(--kw-text-base); color: var(--kw-ink-muted); line-height: var(--kw-leading-snug); }
  .kwb-page-actions { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-2); flex-shrink: 0; }

  /* 3. FilterBar */
  .kwb-filter-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--kw-space-3); min-width: 0; }
  .kwb-section-card-header > .kwb-filter-bar { flex: 1 1 640px; }
  .kwb-filter-left { display: flex; align-items: center; min-width: 0; }
  .kwb-filter-left:empty { display: none; }
  .kwb-filter-search { position: relative; display: flex; align-items: center; flex: 1 1 238px; min-width: 168px; max-width: 320px; }
  .kwb-sort-choice { display: inline-flex; position: relative; align-items: center; min-width: 0; max-width: 100%; }
  .kwb-sort-choice svg { position: absolute; left: var(--kw-space-3); pointer-events: none; color: var(--kw-ink-muted); }

  .kwb-filter-search-icon { position: absolute; left: var(--kw-space-3); color: var(--kw-ink-subtle); pointer-events: none; display: inline-flex; }

  .kwb-filter-search-input {
    width: 100%;
    min-width: 0;
    height: 34px;
    padding: 0 var(--kw-space-3) 0 34px;
    border: 1px solid var(--kw-border);
    border-radius: var(--kw-radius-sm);
    background-color: var(--kw-surface);
    color: var(--kw-ink);
    font-size: var(--kw-text-base);
    transition: border-color var(--kw-duration-fast) var(--kw-ease-standard),
      background-color var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-filter-search-input::placeholder { color: var(--kw-ink-muted); }
  .kwb-filter-search-input:hover, .kwb-filter-select:hover, .kwb-studio-editor:hover { border-color: var(--kw-border-strong); }
  .kwb-filter-search-input:focus, .kwb-studio-editor:focus { border-color: var(--kw-accent); background-color: var(--kw-surface); }

  .kwb-filter-chips { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-1) var(--kw-space-2); min-width: 0; }
  .kwb-filter-chip {
    display: inline-flex;
    align-items: center;
    position: relative;
    gap: var(--kw-space-2);
    min-height: 34px;
    padding: 0 var(--kw-space-2);
    border: 0;
    border-radius: var(--kw-radius-sm);
    background-color: transparent;
    color: var(--kw-ink-muted);
    font-size: var(--kw-text-base);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition: color var(--kw-duration-fast) var(--kw-ease-standard), background-color var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-filter-chip:not(.kwb-filter-chip--active):hover { background-color: var(--kw-surface-elevated); color: var(--kw-ink); }
  .kwb-filter-chip--active { font-weight: 600; color: var(--kw-accent-soft-ink); background-color: var(--kw-accent-soft); }
  .kwb-filter-chip-count { font-variant-numeric: tabular-nums; font-size: var(--kw-text-sm); opacity: 1; }
  .kwb-filter-compact { display: none; }
  .kwb-filter-right { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-2); flex: 1 1 380px; justify-content: flex-end; max-width: 430px; }
  .kwb-filter-select {
    height: 34px;
    padding: 0 var(--kw-space-2) 0 var(--kw-space-8);
    border: 1px solid var(--kw-border);
    border-radius: var(--kw-radius-sm);
    background-color: var(--kw-surface);
    color: var(--kw-ink);
    font-size: var(--kw-text-sm);
    cursor: pointer;
    transition: border-color var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-filter-count { font-size: var(--kw-text-sm); font-variant-numeric: tabular-nums; white-space: nowrap; }

  /* 4. MetricCardStrip */
  .kwb-metric-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
    min-width: 0;
    gap: var(--kw-space-3);
    padding: var(--kw-space-4) 0;
    border-top: 1px solid var(--kw-border);
    border-bottom: 1px solid var(--kw-border);
  }
  .kwb-metric-strip--cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kwb-metric-strip--cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .kwb-metric-strip--cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .kwb-metric-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--kw-space-2);
    padding: var(--kw-space-1) var(--kw-space-6);
    border: 0;
    background: transparent;
    text-align: left;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .kwb-metric-card:first-child { padding-left: 0; }
  .kwb-metric-card + .kwb-metric-card { border-left: 1px solid var(--kw-border); }
  .kwb-metric-card--interactive { cursor: pointer; transition: background-color var(--kw-duration-fast) var(--kw-ease-standard); }
  .kwb-metric-card--interactive:hover { background-color: var(--kw-surface-elevated); }
  .kwb-metric-card--active { background-color: var(--kw-accent-soft); }
  .kwb-board-card--selected { border-color: var(--kw-accent); box-shadow: 0 0 0 1px var(--kw-accent); }
  .kwb-metric-header { display: flex; align-items: center; gap: var(--kw-space-2); flex-wrap: wrap; }
  .kwb-metric-label { font-size: var(--kw-text-sm); font-weight: 500; color: var(--kw-ink-muted); }
  .kwb-metric-value-row { display: flex; align-items: center; gap: var(--kw-space-3); flex-wrap: wrap; }
  .kwb-metric-value { font-family: var(--kw-font-sans); font-size: var(--kw-text-2xl); font-weight: 600; line-height: 1.12; letter-spacing: -0.035em; font-variant-numeric: tabular-nums; color: var(--kw-ink); }
  .kwb-metric-unit { margin-left: var(--kw-space-1); font-size: var(--kw-text-base); font-weight: 450; letter-spacing: normal; color: var(--kw-ink-muted); }
  .kwb-metric-card--blocked .kwb-metric-value { color: var(--kw-state-blocked); }
  .kwb-metric-trend { display: inline-flex; align-items: center; gap: 2px; padding: 2px var(--kw-space-2); border-radius: var(--kw-radius-sm); font-size: var(--kw-text-xs); font-weight: 500; font-variant-numeric: tabular-nums; }
  .kwb-metric-progress { flex: none; width: var(--kw-space-8); }
  .kwb-metric-progress svg { display: block; width: 100%; }
  .kwb-progress-track { color: var(--kw-border); }
  .kwb-progress-arc { color: var(--kw-accent); }
  .kwb-metric-note { font-size: var(--kw-text-xs); color: var(--kw-ink-subtle); }

  /* 5. DataTable */
  .kwb-table-wrap { background-color: var(--kw-surface); border: 1px solid var(--kw-border); border-radius: var(--kw-radius-md); box-shadow: var(--kw-shadow-xs); overflow: hidden; min-width: 0; }
  .kwb-table-scroll { container: kwb-ledger / inline-size; width: 100%; overflow-x: auto; }
  .kwb-table { width: 100%; border-collapse: collapse; text-align: left; font-size: var(--kw-text-base); }
  .kwb-th { padding: var(--kw-space-3) var(--kw-space-4); background-color: var(--kw-surface-elevated); border-bottom: 1px solid var(--kw-border-subtle); font-size: var(--kw-text-sm); font-weight: 500; color: var(--kw-ink-muted); white-space: nowrap; }
  .kwb-th--right, .kwb-td--right { text-align: right; }
  .kwb-th--center, .kwb-td--center { text-align: center; }
  .kwb-col--compact { width: 148px; }
  .kwb-col--numeric { width: 128px; }
  .kwb-col--wide { min-width: 206px; }
  .kwb-th:first-child, .kwb-td:first-child { padding-left: var(--kw-space-5); }
  .kwb-th:last-child, .kwb-td:last-child { padding-right: var(--kw-space-5); }
  .kwb-td:has(.kwb-badge-group) { white-space: nowrap; }
  .kwb-td .kwb-badge-group { flex-wrap: nowrap; gap: var(--kw-space-2); }
  .kwb-td .kwb-badge, .kwb-page-title-line .kwb-badge { font-size: var(--kw-text-sm); border: 0; background: transparent; font-weight: 500; padding: 0; gap: var(--kw-space-2); }
  .kwb-td .kwb-badge--lock { color: var(--kw-lock-ink); }
  .kwb-page-title-line .kwb-badge--muted { color: var(--kw-ink-muted); }
  .kwb-td .kwb-badge--lock svg { width: 13px; height: 13px; }
  .kwb-td .kwb-badge--lock span { display: none; }
  .kwb-td .kwb-badge-dot { width: 7px; height: 7px; }
  .kwb-page-title-line .kwb-badge--muted .kwb-badge-dot { display: none; }
  .kwb-table .kwb-th-btn svg { color: var(--kw-ink-subtle); }
  .kwb-table .kwb-th[aria-sort] .kwb-th-btn { color: var(--kw-ink); }
  .kwb-th-btn { min-height: 34px; margin-block: calc(-1 * var(--kw-space-2)); display: inline-flex; align-items: center; gap: var(--kw-space-1); border: 0; padding: 0; background-color: transparent; color: inherit; font: inherit; letter-spacing: inherit; text-transform: inherit; cursor: pointer; transition: color var(--kw-duration-fast) var(--kw-ease-standard); }
  .kwb-th-btn:hover { color: var(--kw-ink); }
  .kwb-tr { border-bottom: 1px solid var(--kw-border-subtle); background-color: var(--kw-surface); transition: background-color var(--kw-duration-fast) var(--kw-ease-standard); }
  .kwb-tr:last-child { border-bottom: 0; }
  .kwb-tr--clickable { cursor: pointer; }
  .kwb-tr--clickable:hover { background-color: var(--kw-surface-elevated); }
  .kwb-tr--selected, .kwb-tr--selected:hover { background-color: var(--kw-accent-soft); }
  .kwb-td { padding: var(--kw-space-4); color: var(--kw-ink); vertical-align: middle; line-height: var(--kw-leading-normal); }
  .kwb-td--right { font-variant-numeric: tabular-nums; }
  .kwb-td--right .kwb-mono { font-family: var(--kw-font-sans); font-weight: 550; }
  .kwb-td--mono:not(.kwb-td--right) { font-size: var(--kw-text-base); }
  .kwb-td--mono:not(.kwb-td--right) .kwb-mono { font-family: var(--kw-font-sans); font-weight: 550; }
  .kwb-td--compact { padding: var(--kw-space-2) var(--kw-space-3); }
  .kwb-td--mono { font-family: var(--kw-font-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }

  /* 6. BoardColumns */
  .kwb-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: var(--kw-space-4); align-items: start; min-width: 0; }
  .kwb-board-col { display: flex; flex-direction: column; gap: var(--kw-space-3); padding: var(--kw-space-3); background-color: var(--kw-surface-elevated); border: 1px solid var(--kw-border); border-radius: var(--kw-radius-md); min-width: 0; }
  .kwb-board-col-header { display: flex; align-items: center; justify-content: space-between; gap: var(--kw-space-2); padding: var(--kw-space-1) var(--kw-space-1) var(--kw-space-2); border-bottom: 1px solid var(--kw-border); }
  .kwb-board-col-title-row { display: flex; align-items: center; gap: var(--kw-space-2); min-width: 0; }
  .kwb-col-dot { width: 8px; height: 8px; border-radius: var(--kw-radius-pill); flex-shrink: 0; background-color: var(--kw-ink-subtle); }
  .kwb-priority-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: var(--kw-radius-sm); font-size: var(--kw-text-xs); font-weight: 600; }
  .kwb-priority-pill--medium { background-color: var(--kw-accent-soft); color: var(--kw-accent-soft-ink); }
  .kwb-board-col-title { margin: 0; font-size: var(--kw-text-base); font-weight: 650; color: var(--kw-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kwb-board-col-count { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 20px; padding: 0 6px; border-radius: var(--kw-radius-pill); background-color: var(--kw-surface); border: 1px solid var(--kw-border); font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); font-weight: 600; font-variant-numeric: tabular-nums; color: var(--kw-ink-muted); }
  .kwb-board-cards { display: flex; flex-direction: column; gap: var(--kw-space-2); }

  .kwb-board-card {
    display: flex;
    flex-direction: column;
    gap: var(--kw-space-2);
    width: 100%;
    padding: var(--kw-space-3);
    background-color: var(--kw-surface);
    border: 1px solid var(--kw-border);
    border-radius: var(--kw-radius-sm);
    box-shadow: var(--kw-shadow-xs);
    text-align: left;
    cursor: pointer;
    transition: border-color var(--kw-duration-fast) var(--kw-ease-standard),
      transform var(--kw-duration-fast) var(--kw-ease-standard),
      box-shadow var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-board-card:hover { border-color: var(--kw-border-strong); transform: translateY(-1px); box-shadow: var(--kw-shadow-sm); }
  .kwb-board-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--kw-space-2); }
  .kwb-board-card-title { margin: 0; font-size: var(--kw-text-base); font-weight: 600; line-height: var(--kw-leading-snug); color: var(--kw-ink); }
  .kwb-board-card-desc { margin: 0; font-size: var(--kw-text-sm); color: var(--kw-ink-muted); line-height: var(--kw-leading-snug); }
  .kwb-board-card-meta { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--kw-space-2); padding-top: var(--kw-space-1); border-top: 1px solid var(--kw-border-subtle); font-size: var(--kw-text-xs); color: var(--kw-ink-subtle); }
  .kwb-board-card-tags { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-1); }
  .kwb-tag { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border); background-color: var(--kw-surface-elevated); color: var(--kw-ink-muted); font-size: var(--kw-text-xs); }
  .kwb-board-empty { padding: var(--kw-space-4); border: 1px dashed var(--kw-border); border-radius: var(--kw-radius-sm); text-align: center; font-size: var(--kw-text-sm); color: var(--kw-ink-subtle); }

  /* 7. DetailDrawer & 12. ConfirmModal 共享抽屉/弹窗面板语义 */
  .kwb-drawer {
    position: fixed;
    inset: 0 0 0 auto;
    z-index: calc(var(--kw-z-drawer) + 1);
    width: min(100vw, var(--kw-drawer-w));
    display: flex;
    flex-direction: column;
    background-color: var(--kw-surface);
    border-left: 1px solid var(--kw-border);
    box-shadow: var(--kw-shadow-sheet);
    transform: translateX(100%);
    opacity: 0;
    pointer-events: none;
    transition: transform var(--kw-duration-slow) var(--kw-ease-out),
      opacity var(--kw-duration-base) var(--kw-ease-standard);
  }
  .kwb-drawer--open { transform: translateX(0); opacity: 1; pointer-events: auto; }
  .kwb-drawer--wide { width: min(100vw, 560px); }

  .kwb-drawer-header, .kwb-modal-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--kw-space-3);
    padding: var(--kw-space-4) var(--kw-space-5);
    border-bottom: 1px solid var(--kw-border);
    background-color: var(--kw-surface-elevated);
  }
  .kwb-drawer-title-group { display: flex; flex-direction: column; gap: var(--kw-space-1); min-width: 0; }
  .kwb-drawer-title, .kwb-modal-title { margin: 0; font-size: var(--kw-text-lg); font-weight: 700; line-height: var(--kw-leading-tight); color: var(--kw-ink); }
  .kwb-drawer-subtitle { margin: 0; font-size: var(--kw-text-sm); color: var(--kw-ink-muted); }
  .kwb-drawer-body, .kwb-modal-body { overflow-y: auto; padding: var(--kw-space-5); display: flex; flex-direction: column; gap: var(--kw-space-4); }
  .kwb-drawer-body { flex: 1 1 auto; }

  .kwb-lock-banner {
    display: flex;
    align-items: flex-start;
    gap: var(--kw-space-2);
    padding: var(--kw-space-3);
    border-radius: var(--kw-radius-sm);
    background-color: var(--kw-lock-bg);
    border: 1px solid var(--kw-lock-border);
    color: var(--kw-lock-ink);
    font-size: var(--kw-text-sm);
    line-height: var(--kw-leading-snug);
  }
  .kwb-lock-banner-icon { flex-shrink: 0; margin-top: 2px; }
  .kwb-kv-list { display: flex; flex-direction: column; margin: 0; padding: var(--kw-space-2) var(--kw-space-3); background-color: var(--kw-surface-elevated); border: 1px solid var(--kw-border); border-radius: var(--kw-radius-sm); }
  .kwb-kv-pair { display: grid; grid-template-columns: minmax(92px, 124px) minmax(0, 1fr); gap: var(--kw-space-3); padding: var(--kw-space-2) 0; border-bottom: 1px solid var(--kw-border-subtle); }
  .kwb-kv-pair:last-child { border-bottom: 0; }
  .kwb-kv-key { margin: 0; font-size: var(--kw-text-sm); color: var(--kw-ink-subtle); }
  .kwb-kv-val { margin: 0; font-size: var(--kw-text-sm); font-weight: 500; color: var(--kw-ink); word-break: break-word; }

  .kwb-drawer-footer, .kwb-modal-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: var(--kw-space-2);
    padding: var(--kw-space-4) var(--kw-space-5);
    border-top: 1px solid var(--kw-border);
    background-color: var(--kw-surface-elevated);
  }

  /* 8. SectionCard */
  .kwb-section-card { display: flex; flex-direction: column; background-color: var(--kw-surface); border: 1px solid var(--kw-border); border-radius: var(--kw-radius-md); box-shadow: var(--kw-shadow-xs); overflow: hidden; min-width: 0; }
  .kwb-section-card-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--kw-space-3); padding: var(--kw-space-4) var(--kw-space-5); border-bottom: 1px solid var(--kw-border-subtle); }
  .kwb-section-card--compact .kwb-section-card-header, .kwb-section-card--compact .kwb-section-card-body { padding: var(--kw-space-3) var(--kw-space-4); }
  .kwb-section-card-titles { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .kwb-section-card-title { margin: 0; font-size: var(--kw-text-md); font-weight: 650; color: var(--kw-ink); }
  .kwb-section-card-subtitle { margin: 0; font-size: var(--kw-text-sm); color: var(--kw-ink-muted); }
  .kwb-section-card-actions { display: flex; align-items: center; gap: var(--kw-space-2); min-width: 0; max-width: 100%; }
  .kwb-section-card-body { padding: var(--kw-space-5); min-width: 0; }
  .kwb-section-card--flush .kwb-section-card-body { padding: 0; }
  .kwb-section-card--flush .kwb-section-card-header { gap: var(--kw-space-3) var(--kw-space-6); }
  .kwb-section-card--flush .kwb-table-wrap { border: 0; border-radius: 0; box-shadow: none; }
  .kwb-section-card--flush .kwb-section-card-body > .kwb-stack { gap: 0; }
  .kwb-section-card--flush .kwb-section-card-body .kwb-filter-bar {
    padding: var(--kw-space-3) var(--kw-space-5); flex: 0 0 auto;
    border-bottom: 1px solid var(--kw-border-subtle);
  }
  .kwb-section-card--flush .kwb-section-card-body .kwb-empty { border: 0; border-radius: 0; }
  .kwb-section-card--flush .kwb-section-card-title { white-space: normal; overflow-wrap: anywhere; }
  .kwb-section-card--muted { background-color: var(--kw-surface-elevated); }
  .kwb-section-card-footer { display: flex; align-items: center; justify-content: flex-end; gap: var(--kw-space-2); padding: var(--kw-space-3) var(--kw-space-5); border-top: 1px solid var(--kw-border-subtle); background-color: var(--kw-surface-elevated); }

  /* 9. TabSwitch */
  .kwb-tabs { position: relative; display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: var(--kw-radius-md); background-color: var(--kw-surface-elevated); border: 1px solid var(--kw-border); max-width: 100%; overflow-x: auto; }
  .kwb-tabs--sm .kwb-tab { height: 26px; padding: 0 var(--kw-space-2); font-size: var(--kw-text-xs); }
  .kwb-tab {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: var(--kw-space-2);
    height: 30px;
    padding: 0 var(--kw-space-3);
    border: 1px solid transparent;
    border-radius: var(--kw-radius-sm);
    background-color: transparent;
    color: var(--kw-ink-muted);
    font-size: var(--kw-text-sm);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color var(--kw-duration-fast) var(--kw-ease-standard),
      color var(--kw-duration-fast) var(--kw-ease-standard),
      border-color var(--kw-duration-fast) var(--kw-ease-standard),
      box-shadow var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-tab:hover:not(:disabled) { color: var(--kw-ink); }
  .kwb-tab--active, .kwb-tab--active:hover:not(:disabled) { background-color: var(--kw-accent); color: var(--kw-accent-ink); font-weight: 600; box-shadow: var(--kw-shadow-xs); }
  .kwb-tab-count { font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); font-variant-numeric: tabular-nums; opacity: 1; }

  /* 10. FormField */
  .kwb-field { display: flex; flex-direction: column; gap: var(--kw-space-1); min-width: 0; }
  .kwb-field-label { display: inline-flex; align-items: center; gap: var(--kw-space-1); font-size: var(--kw-text-sm); font-weight: 600; color: var(--kw-ink); }
  .kwb-field-required { color: var(--kw-state-blocked); }

  .kwb-input, .kwb-select, .kwb-textarea {
    width: 100%;
    border: 1px solid var(--kw-border);
    border-radius: var(--kw-radius-sm);
    background-color: var(--kw-surface);
    color: var(--kw-ink);
    font-size: var(--kw-text-base);
    transition: border-color var(--kw-duration-fast) var(--kw-ease-standard),
      background-color var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-input, .kwb-select { height: 36px; padding: 0 var(--kw-space-3); }
  .kwb-textarea { min-height: 84px; padding: var(--kw-space-2) var(--kw-space-3); resize: vertical; }
  .kwb-input::placeholder, .kwb-textarea::placeholder { color: var(--kw-ink-subtle); }
  .kwb-input:hover:not(:disabled), .kwb-select:hover:not(:disabled), .kwb-textarea:hover:not(:disabled) { border-color: var(--kw-border-strong); }
  .kwb-input:focus, .kwb-select:focus, .kwb-textarea:focus { border-color: var(--kw-accent); }
  .kwb-input:disabled, .kwb-select:disabled, .kwb-textarea:disabled { background-color: var(--kw-surface-subtle); color: var(--kw-ink-subtle); cursor: not-allowed; }
  .kwb-field--invalid .kwb-input, .kwb-field--invalid .kwb-select, .kwb-field--invalid .kwb-textarea { border-color: var(--kw-state-blocked); }

  .kwb-switch-row { display: flex; align-items: center; justify-content: space-between; gap: var(--kw-space-3); padding: var(--kw-space-2) var(--kw-space-3); border: 1px solid var(--kw-border); border-radius: var(--kw-radius-sm); background-color: var(--kw-surface-elevated); }
  .kwb-switch {
    position: relative;
    display: inline-flex;
    align-items: center;
    width: 40px;
    height: 22px;
    padding: 2px;
    border: 1px solid var(--kw-border-strong);
    border-radius: var(--kw-radius-pill);
    background-color: var(--kw-surface-subtle);
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color var(--kw-duration-fast) var(--kw-ease-standard),
      border-color var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-switch[aria-checked="true"] { background-color: var(--kw-accent); border-color: var(--kw-accent); }
  .kwb-switch:disabled { opacity: 0.5; cursor: not-allowed; }
  .kwb-switch-thumb { width: 16px; height: 16px; border-radius: var(--kw-radius-pill); background-color: var(--kw-surface); box-shadow: var(--kw-shadow-xs); transform: translateX(0); transition: transform var(--kw-duration-fast) var(--kw-ease-standard); }
  .kwb-switch[aria-checked="true"] .kwb-switch-thumb { background-color: var(--kw-accent-ink); transform: translateX(18px); }
  .kwb-field-hint { font-size: var(--kw-text-xs); color: var(--kw-ink-subtle); }
  .kwb-field-error { font-size: var(--kw-text-xs); font-weight: 500; color: var(--kw-state-blocked); }

  /* 11. ActionButton */
  .kwb-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--kw-space-2);
    height: 34px;
    padding: 0 var(--kw-space-3);
    border: 1px solid transparent;
    border-radius: var(--kw-radius-sm);
    font-size: var(--kw-text-sm);
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color var(--kw-duration-fast) var(--kw-ease-standard),
      border-color var(--kw-duration-fast) var(--kw-ease-standard),
      color var(--kw-duration-fast) var(--kw-ease-standard),
      transform var(--kw-duration-fast) var(--kw-ease-standard),
      opacity var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-btn:active:not(:disabled) { transform: translateY(1px); }
  .kwb-btn:disabled, .kwb-nav-item:disabled, .kwb-tab:disabled {
    cursor: not-allowed;
    color: var(--kw-ink-muted);
    background-color: var(--kw-surface-subtle);
    border-color: var(--kw-border-strong);
    box-shadow: none;
  }
  .kwb-btn:disabled { border-color: var(--kw-border-subtle); }
  .kwb-btn--sm { height: 28px; padding: 0 var(--kw-space-2); font-size: var(--kw-text-xs); }
  .kwb-btn--lg { height: 40px; padding: 0 var(--kw-space-4); font-size: var(--kw-text-base); }
  .kwb-btn--icon { width: 32px; height: 32px; padding: 0; }
  .kwb-btn--full { width: 100%; }
  .kwb-btn--primary { background-color: var(--kw-accent); border-color: var(--kw-accent); color: var(--kw-accent-ink); }
  .kwb-btn--primary:hover:not(:disabled) { background-color: var(--kw-accent-hover); border-color: var(--kw-accent-hover); }
  .kwb-btn--secondary { background-color: var(--kw-surface); border-color: var(--kw-border-strong); color: var(--kw-ink); }
  .kwb-btn--secondary:hover:not(:disabled) { background-color: var(--kw-surface-elevated); }
  .kwb-btn--ghost { background-color: transparent; border-color: transparent; color: var(--kw-ink-muted); }
  .kwb-btn--ghost:hover:not(:disabled) { background-color: var(--kw-surface-elevated); color: var(--kw-ink); }
  .kwb-btn--danger { background-color: var(--kw-danger); border-color: var(--kw-danger); color: var(--kw-danger-ink); }
  .kwb-btn--danger:hover:not(:disabled) { background-color: var(--kw-danger-hover); border-color: var(--kw-danger-hover); }

  @keyframes kwb-spin { to { transform: rotate(360deg); } }
  .kwb-spinner { width: 14px; height: 14px; border: 2px solid currentColor; border-right-color: transparent; border-radius: var(--kw-radius-pill); animation: kwb-spin 650ms linear infinite; }

  /* 12. ConfirmModal */
  .kwb-modal-dialog { padding: 0; border: 1px solid var(--kw-border); border-radius: var(--kw-radius-lg); background-color: var(--kw-surface); color: var(--kw-ink); box-shadow: var(--kw-shadow-sheet); width: min(520px, calc(100vw - var(--kw-space-6))); max-height: calc(100vh - var(--kw-space-8)); overflow: hidden; }
  .kwb-modal-dialog::backdrop { background-color: var(--kw-backdrop); }
  .kwb-modal-panel { display: flex; flex-direction: column; max-height: calc(100vh - var(--kw-space-8)); }
  .kwb-modal-desc { margin: var(--kw-space-1) 0 0; font-size: var(--kw-text-sm); color: var(--kw-ink-muted); }

  /* 13. StatusBadge & 统一五态令牌绑定 */
  .kwb-badge-group { display: inline-flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-1); }
  .kwb-badge { display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 var(--kw-space-2); border-radius: var(--kw-radius-pill); border: 1px solid transparent; font-size: var(--kw-text-xs); font-weight: 600; line-height: 1; white-space: nowrap; }
  .kwb-badge--sm { height: 20px; padding: 0 7px; }
  .kwb-badge-dot { width: 6px; height: 6px; border-radius: var(--kw-radius-pill); background-color: currentColor; flex-shrink: 0; }
  .kwb-badge--verified { background-color: var(--kw-state-verified-bg); border-color: var(--kw-state-verified-border); color: var(--kw-state-verified); }
  .kwb-badge--pending, .kwb-badge--unknown { background-color: var(--kw-state-pending-bg); border-color: var(--kw-state-pending-border); color: var(--kw-state-pending); }
  .kwb-badge--muted, .kwb-badge--unevaluated { background-color: var(--kw-state-muted-bg); border-color: var(--kw-state-muted-border); color: var(--kw-state-muted); }
  .kwb-badge--blocked { background-color: var(--kw-state-blocked-bg); border-color: var(--kw-state-blocked-border); color: var(--kw-state-blocked); }
  .kwb-badge--stale { background-color: var(--kw-state-stale-bg); border-color: var(--kw-state-stale-border); color: var(--kw-state-stale); }
  .kwb-badge--lock { background-color: var(--kw-lock-bg); border-color: var(--kw-lock-border); color: var(--kw-lock-ink); }

  .kwb-nav-badge--verified, .kwb-metric-trend--up { background-color: var(--kw-state-verified-bg); color: var(--kw-state-verified); }
  .kwb-nav-badge--pending, .kwb-nav-badge--unknown, .kwb-priority-pill--high { background-color: var(--kw-state-pending-bg); color: var(--kw-state-pending); }
  .kwb-nav-badge--muted, .kwb-nav-badge--unevaluated, .kwb-priority-pill--low, .kwb-metric-trend--flat { background-color: var(--kw-state-muted-bg); color: var(--kw-state-muted); }
  .kwb-nav-badge--blocked, .kwb-priority-pill--critical, .kwb-metric-trend--down { background-color: var(--kw-state-blocked-bg); color: var(--kw-state-blocked); }
  .kwb-nav-badge--stale { background-color: var(--kw-state-stale-bg); color: var(--kw-state-stale); }

  .kwb-col-dot--verified { background-color: var(--kw-state-verified); }
  .kwb-col-dot--pending, .kwb-col-dot--unknown { background-color: var(--kw-state-pending); }
  .kwb-col-dot--muted, .kwb-col-dot--unevaluated { background-color: var(--kw-state-muted); }
  .kwb-col-dot--blocked { background-color: var(--kw-state-blocked); }
  .kwb-col-dot--stale { background-color: var(--kw-state-stale); }

  /* 14. EmptyState */
  .kwb-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: var(--kw-space-3); padding: var(--kw-space-10) var(--kw-space-6); background-color: var(--kw-surface); border: 1px dashed var(--kw-border-strong); border-radius: var(--kw-radius-md); }
  .kwb-empty--compact { padding: var(--kw-space-6) var(--kw-space-4); }
  .kwb-empty-icon { width: 44px; height: 44px; border-radius: var(--kw-radius-md); background-color: var(--kw-surface-elevated); border: 1px solid var(--kw-border); color: var(--kw-ink-muted); }
  .kwb-empty-title { margin: 0; font-size: var(--kw-text-md); font-weight: 650; color: var(--kw-ink); }
  .kwb-empty-desc { margin: 0; max-width: 400px; font-size: var(--kw-text-sm); color: var(--kw-ink-muted); }

  /* 15. ToastBar */
  .kwb-toast { pointer-events: auto; display: flex; align-items: flex-start; justify-content: space-between; gap: var(--kw-space-3); padding: var(--kw-space-3) var(--kw-space-4); border-radius: var(--kw-radius-md); border: 1px solid var(--kw-border); border-left-width: 3px; background-color: var(--kw-surface); color: var(--kw-ink); box-shadow: var(--kw-shadow-md); animation: kwb-toast-in var(--kw-duration-base) var(--kw-ease-out); }
  @keyframes kwb-toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  .kwb-toast--verified { border-left-color: var(--kw-state-verified); }
  .kwb-toast--pending, .kwb-toast--unknown { border-left-color: var(--kw-state-pending); }
  .kwb-toast--blocked { border-left-color: var(--kw-state-blocked); }
  .kwb-toast--muted, .kwb-toast--unevaluated, .kwb-toast--stale { border-left-color: var(--kw-accent); }
  .kwb-toast-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .kwb-toast-title { font-size: var(--kw-text-sm); font-weight: 650; color: var(--kw-ink); }
  .kwb-toast-desc { font-size: var(--kw-text-xs); color: var(--kw-ink-muted); }

  /* Eu3InspectorDrawer */
  .kwb-eu-validation-bar { display: flex; align-items: flex-start; gap: var(--kw-space-2); padding: var(--kw-space-3); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-state-verified-border); background-color: var(--kw-state-verified-bg); color: var(--kw-state-verified); font-size: var(--kw-text-sm); line-height: var(--kw-leading-snug); }
  .kwb-eu-stats-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--kw-space-2); }
  .kwb-eu-stat-box { display: flex; flex-direction: column; gap: 2px; padding: var(--kw-space-3); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border); background-color: var(--kw-surface-elevated); }
  .kwb-eu-stat-num { font-family: var(--kw-font-mono); font-size: var(--kw-text-lg); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--kw-ink); }
  .kwb-eu-stat-label { font-size: var(--kw-text-xs); color: var(--kw-ink-muted); }
  .kwb-eu-tree { display: flex; flex-direction: column; gap: var(--kw-space-2); }
  .kwb-eu-node { display: flex; flex-direction: column; gap: var(--kw-space-2); padding: var(--kw-space-3); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border); background-color: var(--kw-surface); }
  .kwb-eu-node[data-depth="1"] { margin-left: var(--kw-space-3); }
  .kwb-eu-node[data-depth="2"] { margin-left: var(--kw-space-6); }
  .kwb-eu-node[data-depth="3"] { margin-left: var(--kw-space-8); }
  .kwb-eu-node[data-depth="4"], .kwb-eu-node[data-depth="5"] { margin-left: var(--kw-space-10); }
  .kwb-eu-node-head { display: flex; align-items: center; justify-content: space-between; gap: var(--kw-space-2); flex-wrap: wrap; }
  .kwb-eu-node-title { display: inline-flex; align-items: center; gap: var(--kw-space-2); font-size: var(--kw-text-sm); font-weight: 600; color: var(--kw-ink); }
  .kwb-eu-level-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: var(--kw-radius-sm); background-color: var(--kw-accent-soft); color: var(--kw-accent-soft-ink); font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); font-weight: 700; }
  .kwb-eu-slot-tag { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border); background-color: var(--kw-surface-elevated); color: var(--kw-ink-muted); font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); }
  .kwb-eu-trait-list { display: flex; flex-wrap: wrap; gap: var(--kw-space-1); }
  .kwb-eu-trait-chip { padding: 1px 6px; border-radius: var(--kw-radius-pill); background-color: var(--kw-surface-elevated); border: 1px solid var(--kw-border-subtle); color: var(--kw-ink-subtle); font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); }
  .kwb-eu-identity-line { font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); color: var(--kw-ink-subtle); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* EU 3.0 装配引擎 · 阻断裁决单与装配工坊分栏 */
  .kwb-assembly-stage { display: flex; flex-direction: column; gap: var(--kw-space-5); min-width: 0; }
  .kwb-verdict-banner { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: var(--kw-space-3); padding: var(--kw-space-4); border-radius: var(--kw-radius-md); border: 1px solid var(--kw-state-blocked-border); border-left-width: 4px; border-left-color: var(--kw-state-blocked); background-color: var(--kw-state-blocked-bg); color: var(--kw-state-blocked); }
  .kwb-verdict-banner-main { display: flex; align-items: flex-start; gap: var(--kw-space-3); min-width: 0; flex: 1 1 320px; }
  .kwb-verdict-banner-icon { flex-shrink: 0; margin-top: 2px; }
  .kwb-verdict-banner-title { margin: 0; font-size: var(--kw-text-md); font-weight: 700; line-height: var(--kw-leading-tight); color: var(--kw-state-blocked); }
  .kwb-verdict-banner-summary { margin: var(--kw-space-1) 0 0; font-size: var(--kw-text-sm); line-height: var(--kw-leading-snug); color: var(--kw-ink); }
  .kwb-verdict-meta-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--kw-space-3); min-width: 0; }
  .kwb-verdict-meta-cell { display: flex; flex-direction: column; gap: var(--kw-space-1); padding: var(--kw-space-3); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border); background-color: var(--kw-surface-elevated); min-width: 0; }
  .kwb-verdict-meta-label { font-size: var(--kw-text-xs); color: var(--kw-ink-subtle); }
  .kwb-verdict-meta-value { font-family: var(--kw-font-mono); font-size: var(--kw-text-sm); font-weight: 650; color: var(--kw-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kwb-verdict-list { display: flex; flex-direction: column; gap: var(--kw-space-3); min-width: 0; }
  .kwb-verdict-item { display: flex; flex-direction: column; gap: var(--kw-space-2); padding: var(--kw-space-4); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border); border-left-width: 3px; border-left-color: var(--kw-state-blocked); background-color: var(--kw-surface); min-width: 0; }
  .kwb-verdict-item--warning { border-left-color: var(--kw-state-pending); }
  .kwb-verdict-item-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--kw-space-2); }
  .kwb-verdict-code { display: inline-flex; align-items: center; padding: 2px var(--kw-space-2); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-state-blocked-border); background-color: var(--kw-state-blocked-bg); color: var(--kw-state-blocked); font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); font-weight: 700; }
  .kwb-verdict-item--warning .kwb-verdict-code { border-color: var(--kw-state-pending-border); background-color: var(--kw-state-pending-bg); color: var(--kw-state-pending); }
  .kwb-verdict-anchors { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-2); }
  .kwb-verdict-anchor { display: inline-flex; align-items: center; gap: var(--kw-space-1); padding: 2px var(--kw-space-2); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border); background-color: var(--kw-surface-elevated); color: var(--kw-ink-muted); font-family: var(--kw-font-mono); font-size: var(--kw-text-xs); max-width: 100%; word-break: break-all; }
  .kwb-verdict-message { margin: 0; font-size: var(--kw-text-base); font-weight: 500; line-height: var(--kw-leading-snug); color: var(--kw-ink); }
  .kwb-verdict-suggestion { display: flex; align-items: flex-start; gap: var(--kw-space-2); padding: var(--kw-space-2) var(--kw-space-3); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border-subtle); background-color: var(--kw-surface-elevated); color: var(--kw-ink-muted); font-size: var(--kw-text-sm); line-height: var(--kw-leading-snug); }
  .kwb-verdict-suggestion-label { flex-shrink: 0; font-weight: 650; color: var(--kw-ink); }
  .kwb-lock-action-note { display: flex; align-items: center; gap: var(--kw-space-2); width: 100%; padding: var(--kw-space-2) var(--kw-space-3); border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-lock-border); background-color: var(--kw-lock-bg); color: var(--kw-lock-ink); font-size: var(--kw-text-xs); line-height: var(--kw-leading-snug); }

  .kwb-studio-split { display: grid; grid-template-columns: minmax(340px, 430px) minmax(0, 1fr); gap: var(--kw-space-5); align-items: start; min-width: 0; }
  .kwb-studio-pane { display: flex; flex-direction: column; gap: var(--kw-space-4); min-width: 0; }
  .kwb-studio-preset-bar { display: flex; align-items: center; flex-wrap: wrap; gap: var(--kw-space-2); min-width: 0; }
  .kwb-studio-editor {
    width: 100%;
    min-height: 440px;
    padding: var(--kw-space-3);
    border: 1px solid var(--kw-border);
    border-radius: var(--kw-radius-sm);
    background-color: var(--kw-surface-elevated);
    color: var(--kw-ink);
    font-family: var(--kw-font-mono);
    font-size: var(--kw-text-xs);
    line-height: var(--kw-leading-normal);
    tab-size: 2;
    resize: vertical;
    transition: border-color var(--kw-duration-fast) var(--kw-ease-standard),
      background-color var(--kw-duration-fast) var(--kw-ease-standard);
  }
  .kwb-studio-preview { display: flex; flex-direction: column; gap: var(--kw-space-4); padding: var(--kw-space-5); border: 1px solid var(--kw-border); border-radius: var(--kw-radius-md); background-color: var(--kw-bg); min-width: 0; }

  /* 响应式断点：1440 / 768 / 390 零水平溢出 */
  .kwb-filter-right, .kwb-filter-select, .kwb-page-actions { min-width: 0; max-width: 100%; }
  .kwb-drawer, .kwb-modal-panel, .kwb-board-card { overflow-wrap: anywhere; }
  .kwb-drawer summary { cursor: pointer; }
  .kwb-drawer-body:focus-visible, .kwb-tr:focus-visible { outline-offset: -2px; }
  @media (max-width: 1024px) {
    .kwb-grid-3, .kwb-verdict-meta-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .kwb-studio-split { grid-template-columns: minmax(0, 1fr); }
    .kwb-main-inner { padding: var(--kw-space-5); }
  }

  @media (max-width: 768px) {
    .kwb-topbar { padding: 0 var(--kw-space-3); gap: var(--kw-space-2); }
    .kwb-brand-tag { display: none; }
    .kwb-skin-btn { min-height: 40px; }
    .kwb-page-header-row { gap: var(--kw-space-3); }
    .kwb-metric-card { padding: var(--kw-space-2) var(--kw-space-4); }
    .kwb-metric-card:nth-child(odd) { padding-left: 0; border-left: 0; }

    .kwb-filter-right { flex: 1 1 100%; max-width: none; justify-content: flex-start; }
    .kwb-filter-search { max-width: none; }
    .kwb-td, .kwb-th { padding-inline: var(--kw-space-3); }
    .kwb-section-card--flush .kwb-section-card-header { padding: var(--kw-space-4); }
    .kwb-section-card--flush .kwb-section-card-header > .kwb-filter-bar { flex-basis: 100%; }
    .kwb-table { min-width: 680px; }
    .kwb-tabs--sm .kwb-tab, .kwb-filter-chip { min-height: 32px; }
    .kwb-shell-body, .kwb-shell-body--collapsed, .kwb-grid-2, .kwb-grid-3, .kwb-board { grid-template-columns: minmax(0, 1fr); }
    .kwb-sidebar {
      position: fixed;
      top: var(--kw-topbar-h);
      left: 0;
      bottom: 0;
      z-index: var(--kw-z-drawer);
      width: var(--kw-sidebar-w);
      box-shadow: var(--kw-shadow-sheet);
      transform: translateX(-100%);
      transition: transform var(--kw-duration-base) var(--kw-ease-out);
    }
    .kwb-sidebar--mobile-open { transform: translateX(0); }
    .kwb-main-inner { padding: var(--kw-space-4); gap: var(--kw-space-4); }
    .kwb-metric-strip--cols-2, .kwb-metric-strip--cols-3, .kwb-metric-strip--cols-4, .kwb-eu-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  @media (max-width: 480px) {
    .kwb-topbar-center { display: none; }
    .kwb-studio-preview { padding: var(--kw-space-3); }
    .kwb-main-inner { padding-top: var(--kw-space-5); }
    .kwb-page-title-group { flex-basis: 170px; }
    .kwb-metric-strip { gap: 0; padding: var(--kw-space-1) 0; }
    .kwb-metric-strip .kwb-metric-card {
      display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center;
      gap: var(--kw-space-3); padding: var(--kw-space-2) 0; border-left: 0;
    }
    .kwb-metric-value-row { grid-column: 2; grid-row: 1; }
    .kwb-metric-value { font-size: var(--kw-text-xl); }
    .kwb-metric-label { font-size: var(--kw-text-base); }
    .kwb-metric-note { grid-column: 1/-1; }
    .kwb-metric-progress { order: -1; width: var(--kw-space-6); }

    .kwb-topbar-right { gap: var(--kw-space-1); }
    .kwb-filter-search { max-width: none; min-width: 0; flex-basis: 100%; }
    .kwb-metric-strip, .kwb-metric-strip--cols-2, .kwb-metric-strip--cols-3, .kwb-metric-strip--cols-4, .kwb-verdict-meta-grid { grid-template-columns: minmax(0, 1fr); }
    .kwb-toast-slot { left: var(--kw-space-3); right: var(--kw-space-3); bottom: var(--kw-space-3); max-width: none; }
  }


  /* Keep status, quantity and identity readable without a clipped trailing column.
     Other schemas keep the scrollable table, including its sortable header. */
  @container kwb-ledger (width > 904px) {
    .kwb-table--records { table-layout: fixed; }
    .kwb-table--records .kwb-th:nth-child(n+3):nth-last-child(n+3) { width: 17%; }
    .kwb-table--records .kwb-th:last-child { width: 156px; }
    .kwb-table--records .kwb-td { overflow-wrap: anywhere; text-wrap: balance; }
  }
  @container kwb-ledger (min-width: 728px) and (max-width: 904px) {
    .kwb-table--records { table-layout: fixed; }
    .kwb-table--records :is(.kwb-td, .kwb-th) { padding-inline: var(--kw-space-2); overflow-wrap: anywhere; text-wrap: balance; }
    .kwb-table--records :is(.kwb-td, .kwb-th):first-child { padding-left: var(--kw-space-4); width: 124px; }
    .kwb-table--records :is(.kwb-td, .kwb-th):last-child { padding-right: var(--kw-space-4); width: 124px; }
    .kwb-table--records .kwb-th:not(:first-child, :last-child) { width: 114px; }
    .kwb-table--records .kwb-th.kwb-col--wide { width: auto; min-width: 0; }
    .kwb-table--records .kwb-th.kwb-col--numeric { width: 88px; }
    .kwb-table--records .kwb-td--mono, .kwb-table--records .kwb-td:has(.kwb-badge-group) { white-space: normal; }
  }
  @container kwb-ledger (width < 728px) {
    .kwb-table--records, .kwb-table--records tbody { display: block; width: 100%; min-width: 0; }
    .kwb-table--records thead { display: none; }
    .kwb-table--records .kwb-tr {
      display: grid; grid-template-columns: minmax(0, 1fr) fit-content(46%); align-items: center;
      gap: var(--kw-space-1) var(--kw-space-3); padding: var(--kw-space-3) var(--kw-space-4);
    }
    .kwb-table--records .kwb-tr .kwb-td {
      min-width: 0; padding: 0; overflow-wrap: anywhere; white-space: normal;
      font-size: var(--kw-text-sm); color: var(--kw-ink-muted);
    }
    .kwb-table--records .kwb-tr .kwb-td:nth-child(2) {
      grid-area: 2 / 1; text-wrap: balance; color: var(--kw-ink); font-weight: 550; font-size: var(--kw-text-base);
    }
    .kwb-table--records .kwb-tr .kwb-td:nth-last-child(2) {
      grid-area: 2 / 2; color: var(--kw-ink); text-align: right; font-size: var(--kw-text-base);
    }
    .kwb-table--records .kwb-td:last-child { grid-area: 1 / 2; text-align: right; }
    .kwb-table--records .kwb-td:last-child .kwb-badge { white-space: normal; text-align: left; }
    .kwb-table--records .kwb-td:first-child { grid-area: 1 / 1; }
    .kwb-table--records .kwb-td:nth-child(4):nth-last-child(3) { text-align: right; }
  }

  @media (max-width: 600px) {
    .kwb-filter-bar { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--kw-space-2); }
    .kwb-filter-bar:has(.kwb-filter-right > .kwb-btn) { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; }
    .kwb-filter-chips { display: none; }
    .kwb-filter-select.kwb-filter-compact { display: block; padding-inline: var(--kw-space-2); }
    .kwb-filter-right { display: contents; }
    .kwb-filter-left, .kwb-sort-choice, .kwb-filter-select { width: 100%; }
    .kwb-filter-left:only-child, .kwb-filter-left:not(:has(+ .kwb-filter-right .kwb-sort-choice)) { grid-column: 1 / -1; }
    .kwb-filter-left:empty + .kwb-filter-right .kwb-sort-choice { grid-column: 1 / -1; }
    .kwb-filter-search { grid-column: 1 / -1; grid-row: 2; max-width: none; min-width: 0; }
    .kwb-filter-right .kwb-filter-count { grid-column: 1 / -1; }
    .kwb-sort-choice svg { display: none; }
    .kwb-filter-select { padding-inline: var(--kw-space-2); font-size: var(--kw-text-base); }
    .kwb-filter-bar .kwb-filter-select { text-overflow: ellipsis; }
  }

  @media (max-width: 360px) {
    .kwb-page-title-group { flex-basis: 148px; }
    .kwb-page-title-line { row-gap: var(--kw-space-1); }
    .kwb-page-header-row { column-gap: var(--kw-space-2); }
    .kwb-filter-bar:has(.kwb-filter-right > .kwb-btn) { grid-template-columns: minmax(0, 1fr) auto; }
    .kwb-filter-bar:has(.kwb-filter-right > .kwb-btn) .kwb-filter-left { grid-column: 1 / -1; }
    .kwb-filter-bar:has(.kwb-filter-right > .kwb-btn) .kwb-filter-search { grid-row: 3; }
  }

  /* Talmo search affordance. Keep the native controls and their accessible names. */
  .kwb-search-key {
    position: absolute; right: var(--kw-space-2); cursor: text;
    display: grid; place-items: center; width: 18px; height: 20px;
    border-radius: var(--kw-radius-sm); border: 1px solid var(--kw-border);
    background-color: var(--kw-surface); color: var(--kw-ink-subtle); font: 500 var(--kw-text-sm) var(--kw-font-mono);
  }
  .kwb-filter-search:is(:focus-within, [data-filled="true"]) .kwb-search-key { display: none; }
  .kwb-filter-search:not(:focus-within)[data-filled="false"] .kwb-filter-search-input { padding-right: var(--kw-space-8); }
  .kwb-sort-choice .kwb-sort-chevron { right: var(--kw-space-3); left: auto; }
  .kwb-sort-choice .kwb-filter-select { appearance: none; padding-right: var(--kw-space-8); }
  @media (max-width: 768px), (pointer: coarse) {
    .kwb-search-key { display: none; }
    .kwb-filter-search:not(:focus-within)[data-filled="false"] .kwb-filter-search-input { padding-right: var(--kw-space-2); }
  }
  @media (max-width: 600px) {
    .kwb-sort-choice .kwb-filter-select { appearance: auto; padding-right: var(--kw-space-2); }
  }
  .kwb-ledger-cell { display: grid; gap: 2px; min-width: 0; line-height: var(--kw-leading-snug); }
  .kwb-ledger-cell-primary { font-weight: 600; }
  .kwb-ledger-cell-secondary {
    color: var(--kw-ink-muted); font: 400 var(--kw-text-sm)/var(--kw-leading-snug) var(--kw-font-sans);
    white-space: normal; overflow-wrap: anywhere;
  }

  /* Ledger: Talmo's inverse leading reading, Refract's shared orbit and a single
     comparison surface for the other readings. Unspecified layouts keep their existing composition. */
  [data-layout="ledger"] .kwb-topbar { background: var(--kw-bg); border-color: var(--kw-border); }
  [data-layout="ledger"] .kwb-brand { font-weight: 700; font-size: var(--kw-text-md); }
  [data-layout="ledger"] .kwb-brand-symbol {
    width: 30px; height: 30px; border-radius: var(--kw-radius-pill);
    align-items: center; justify-content: center; background: var(--kw-ink); color: var(--kw-surface);
  }
  [data-layout="ledger"] .kwb-brand-symbol svg { width: 17px; height: 17px; }
  [data-layout="ledger"] .kwb-topbar-right .kwb-btn--icon {
    background-color: var(--kw-surface); border-color: var(--kw-border-subtle);
  }
  [data-layout="ledger"] .kwb-topbar-right .kwb-btn--icon:is(:hover, [aria-expanded="true"]) {
    border-color: var(--kw-border-strong); color: var(--kw-ink);
  }
  [data-layout="ledger"] .kwb-btn { border-radius: var(--kw-radius-pill); }
  [data-layout="ledger"] .kwb-btn--primary:not(:disabled) {
    background-color: var(--kw-ink); border-color: var(--kw-ink); color: var(--kw-surface);
  }
  [data-layout="ledger"] .kwb-btn--primary:hover:not(:disabled) {
    background-color: var(--kw-ink-muted); border-color: var(--kw-ink-muted);
  }
  [data-layout="ledger"] .kwb-page-actions .kwb-btn { padding-inline: var(--kw-space-4); }
  [data-layout="ledger"] .kwb-page-title-line .kwb-badge--muted {
    gap: var(--kw-space-1); padding: 0 var(--kw-space-2); font-size: var(--kw-text-xs);
    background-color: var(--kw-surface-subtle); color: var(--kw-ink-muted);
  }
  [data-layout="ledger"] .kwb-metric-strip {
    padding: 0; gap: 0; border: 0; border-radius: var(--kw-radius-lg);
    background-color: var(--kw-surface); box-shadow: var(--kw-shadow-sm);
  }
  [data-layout="ledger"] .kwb-metric-strip .kwb-metric-card {
    display: grid; align-items: center; align-content: center; grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--kw-space-1) var(--kw-space-2); min-height: 116px;
    padding: var(--kw-space-4) var(--kw-space-6); border: none;
  }
  [data-layout="ledger"] .kwb-metric-card { --kwb-orbit-track: var(--kw-border); --kwb-orbit-value: var(--kw-accent); }
  [data-layout="ledger"] .kwb-metric-card:first-child {
    border-radius: var(--kw-radius-lg); color: var(--kw-surface); background: var(--kw-ink);
    --kwb-orbit-track: color-mix(in srgb, var(--kw-surface) 20%, var(--kw-ink));
    --kwb-orbit-value: var(--kw-surface);
  }
  [data-layout="ledger"] .kwb-metric-card:nth-child(n+3)::before {
    content: ""; width: 1px; position: absolute; inset: var(--kw-space-5) auto var(--kw-space-5) 0;
    background: var(--kw-border);
  }
  [data-layout="ledger"] .kwb-metric-header { grid-area: 1 / 1; }
  [data-layout="ledger"] .kwb-metric-value-row { display: contents; }
  [data-layout="ledger"] .kwb-metric-value { grid-area: 2 / 1; line-height: var(--kw-leading-tight); font-weight: 650; }
  [data-layout="ledger"] .kwb-metric-note { grid-area: 3 / 1; font-size: var(--kw-text-sm); color: var(--kw-ink-muted); }
  [data-layout="ledger"] .kwb-metric-label { font-weight: 550; }
  [data-layout="ledger"] .kwb-metric-card:first-child .kwb-metric-value { color: inherit; }
  [data-layout="ledger"] .kwb-metric-card:first-child :is(.kwb-metric-label, .kwb-metric-note, .kwb-metric-unit) {
    color: color-mix(in srgb, var(--kw-surface) 82%, var(--kw-ink));
  }
  [data-layout="ledger"] :is(.kwb-metric-icon, .kwb-metric-progress, .kwb-metric-volumes) { grid-area: 1 / 2 / 4; }
  [data-layout="ledger"] .kwb-metric-icon {
    display: grid; place-items: center; align-self: start; width: 36px; height: 36px;
    border-radius: var(--kw-radius-pill); color: var(--kw-ink-muted); background: var(--kw-surface-subtle);
  }
  [data-layout="ledger"] .kwb-metric-card--blocked .kwb-metric-icon {
    color: var(--kw-state-blocked); background: var(--kw-state-blocked-bg);
  }
  [data-layout="ledger"] .kwb-metric-orbit { position: relative; width: 76px; display: grid; place-items: center; }
  .kwb-metric-progress .kwb-progress-graphic { height: auto; }
  .kwb-orbit-reading {
    position: absolute; color: inherit; font: 650 var(--kw-text-md)/1 var(--kw-font-sans);
    font-variant-numeric: tabular-nums; letter-spacing: -0.03em;
  }
  [data-layout="ledger"] .kwb-metric-card .kwb-ratio-value {
    grid-area: 2 / 1; color: inherit; font-size: var(--kw-text-2xl); font-weight: 650;
    line-height: var(--kw-leading-tight); font-variant-numeric: tabular-nums; letter-spacing: -0.03em;
  }
  .kwb-ratio-value span { font-size: var(--kw-text-xl); font-weight: 500; }
  .kwb-ratio-value small { font-size: var(--kw-text-base); font-weight: 450; }
  [data-layout="ledger"] .kwb-metric-card:first-child:has(.kwb-ratio-value) .kwb-metric-header { align-self: end; }
  [data-layout="ledger"] .kwb-metric-card:first-child .kwb-ratio-value { align-self: start; color: inherit; }
  [data-layout="ledger"] .kwb-metric-card:first-child .kwb-ratio-value :is(span, small) {
    color: color-mix(in srgb, currentColor 78%, transparent);
  }
  [data-layout="ledger"] .kwb-metric-card:has(.kwb-ratio-value) .kwb-metric-orbit { grid-row: 1 / 3; }
  :is([data-layout="ledger"] [data-theme="dark"], [data-theme="dark"] [data-layout="ledger"]) .kwb-metric-card:first-child {
    --kwb-orbit-track: color-mix(in srgb, var(--kw-ink) 32%, var(--kw-surface));
    --kwb-orbit-value: var(--kw-accent);
    background: color-mix(in srgb, var(--kw-surface) 86%, var(--kw-ink));
    color: var(--kw-ink);
  }
  :is([data-layout="ledger"] [data-theme="dark"], [data-theme="dark"] [data-layout="ledger"])
    .kwb-metric-card:first-child :is(.kwb-metric-label, .kwb-metric-note, .kwb-metric-unit) { color: var(--kw-ink); }
  .kwb-metric-volumes { width: 68px; height: 44px; color: var(--kw-accent); align-self: center; }
  .kwb-metric-volumes rect:not([data-peak="true"]) { opacity: 0.42; }

  /* Talmo's segmented toolbar, followed by the BOM table's horizontal rules. */
  [data-layout="ledger"] .kwb-section-card--flush {
    border-color: var(--kw-border-subtle); border-radius: var(--kw-radius-lg); box-shadow: var(--kw-shadow-sm);
  }
  [data-layout="ledger"] .kwb-section-card--flush .kwb-section-card-header {
    border: 0; column-gap: var(--kw-space-5); padding: var(--kw-space-4) var(--kw-space-5);
  }
  [data-layout="ledger"] .kwb-filter-chips {
    border-radius: var(--kw-radius-pill); gap: 2px;
    padding: 3px; background: var(--kw-bg); max-width: 100%;
  }
  [data-layout="ledger"] .kwb-filter-chip {
    gap: 6px; min-height: 30px; padding-inline: var(--kw-space-3); border-radius: var(--kw-radius-pill);
    font-size: var(--kw-text-sm);
  }
  [data-layout="ledger"] .kwb-filter-chip-count { font-weight: 600; font-family: var(--kw-font-sans); }
  [data-layout="ledger"] .kwb-filter-chip--active { background: var(--kw-ink); color: var(--kw-surface); }
  [data-layout="ledger"] .kwb-filter-chip:not(.kwb-filter-chip--active):hover { background: var(--kw-surface); }
  [data-layout="ledger"] :is(.kwb-filter-search-input, .kwb-filter-select) {
    border-radius: var(--kw-radius-pill); font-size: var(--kw-text-sm);
  }
  [data-layout="ledger"] .kwb-filter-search-input { font-size: var(--kw-text-base); }
  [data-layout="ledger"] .kwb-filter-right { max-width: 480px; flex-basis: 368px; }
  [data-layout="ledger"] .kwb-table .kwb-th { font-weight: 500; padding-block: var(--kw-space-2); }
  @media (hover: hover) {
    [data-layout="ledger"] .kwb-th:not([aria-sort]) .kwb-th-btn svg { opacity: 0; }
  }
  [data-layout="ledger"] .kwb-th:not([aria-sort]) .kwb-th-btn:is(:hover, :focus-visible) svg { opacity: 1; }
  [data-layout="ledger"] .kwb-tr--clickable:is(:hover,:focus-visible) { background: var(--kw-surface-elevated); }
  [data-layout="ledger"] .kwb-tr--clickable:is(:hover,:focus-visible) .kwb-ledger-cell-primary {
    color: var(--kw-accent-soft-ink);
  }
  [data-layout="ledger"] .kwb-td:not(.kwb-td--compact) { padding-block: var(--kw-space-3); }
  @media (max-height: 810px) and (min-width: 960px) {
    [data-layout="ledger"] .kwb-td:not(.kwb-td--compact) { padding-block: var(--kw-space-2); }
  }
  [data-layout="ledger"] .kwb-table .kwb-td--mono:not(.kwb-td--right) .kwb-mono {
    color: var(--kw-ink-muted); font: 500 var(--kw-text-sm) var(--kw-font-mono);
  }
  [data-layout="ledger"] .kwb-table .kwb-td--right .kwb-mono { font-weight: 650; }
  [data-layout="ledger"] .kwb-td .kwb-badge:not(.kwb-badge--lock) {
    gap: 6px; padding-inline: var(--kw-space-2); font-size: var(--kw-text-sm);
    height: auto; min-height: 24px; line-height: var(--kw-leading-snug); padding-block: 2px;
    background-color: color-mix(in srgb, currentColor 8%, var(--kw-surface));
    border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  }
  [data-layout="ledger"] .kwb-td .kwb-badge-group { gap: 6px; }
  [data-layout="ledger"] .kwb-badge--lock { color: var(--kw-ink-muted); }
  [data-layout="ledger"] .kwb-td .kwb-badge-dot { height: 6px; width: 6px; }
  [data-layout="ledger"] .kwb-section-card .kwb-td .kwb-badge { white-space: normal; }
  [data-layout="ledger"] .kwb-td .kwb-badge-group { max-width: 100%; white-space: normal; }
  [data-layout="ledger"] .kwb-tr:focus-visible { outline: 2px solid var(--kw-focus-guide); }

  /* Keep status, metadata and the protected operation in the same inspection drawer. */
  [data-layout="ledger"] :is(.kwb-drawer-header, .kwb-modal-header, .kwb-drawer-footer, .kwb-modal-footer) {
    background: var(--kw-surface); border-color: var(--kw-border-subtle);
  }
  [data-layout="ledger"] .kwb-drawer-header { padding-block: var(--kw-space-6); }
  [data-layout="ledger"] .kwb-drawer-footer .kwb-btn--danger:not(:disabled) {
    background: var(--kw-surface); color: var(--kw-state-blocked); border-color: var(--kw-state-blocked-border);
  }
  [data-layout="ledger"] .kwb-drawer-footer .kwb-btn--danger:not(:disabled):hover { background: var(--kw-state-blocked-bg); }
  @media (max-width: 365px) {
    [data-layout="ledger"] .kwb-drawer-footer { padding-inline: var(--kw-space-3); gap: var(--kw-space-1); }
    [data-layout="ledger"] .kwb-drawer-footer .kwb-btn { padding-inline: var(--kw-space-2); gap: var(--kw-space-1); }
  }
  [data-layout="ledger"] .kwb-kv-list { padding: 0; border: 0; background: none; }
  [data-layout="ledger"] .kwb-kv-pair {
    padding-block: var(--kw-space-3); grid-template-columns: minmax(76px, 26%) minmax(0, 1fr);
  }
  [data-layout="ledger"] .kwb-kv-val { font-size: var(--kw-text-base); }
  [data-layout="ledger"] .kwb-drawer-body { gap: var(--kw-space-3); }
  [data-layout="ledger"] .kwb-lock-banner { border: 0; border-radius: var(--kw-radius-md); }
  [data-layout="ledger"] .kwb-lock-banner .kwb-stack { gap: var(--kw-space-1); }

  /* Talmo booking form: keep related pairs together and long notes full width. */
  [data-layout="ledger"] .kwb-modal-dialog { width: min(612px, calc(100vw - var(--kw-space-8))); }
  [data-layout="ledger"] .kwb-modal-body > .kwb-stack { gap: var(--kw-space-3); }
  [data-layout="ledger"] :is(.kwb-input, .kwb-select, .kwb-textarea):focus { outline-offset: 0; border-color: transparent; }
  [data-layout="ledger"] .kwb-field--invalid :is(.kwb-input, .kwb-select, .kwb-textarea):focus { outline-color: var(--kw-state-blocked); }
  @media (min-width: 600px) {
    [data-layout="ledger"] .kwb-modal-body > .kwb-stack {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--kw-space-4);
    }
    [data-layout="ledger"] .kwb-modal-body .kwb-field:has(textarea) { grid-column: 1 / -1; }
    [data-layout="ledger"] :is(.kwb-modal-header, .kwb-modal-body, .kwb-modal-footer) { padding-inline: var(--kw-space-6); }
  }
  @media (max-width: 1150px) {
    [data-layout="ledger"] .kwb-metric-strip .kwb-metric-card { padding-inline: var(--kw-space-4); }
    [data-layout="ledger"] .kwb-metric-orbit { width: 60px; }
    .kwb-metric-volumes { width: 52px; }
    .kwb-orbit-reading { font-size: var(--kw-text-base); }
    [data-layout="ledger"] .kwb-filter-right { flex-basis: 320px; }
    [data-layout="ledger"] .kwb-filter-chip { padding-inline: var(--kw-space-2); }
  }
  @media (min-width: 601px) and (max-width: 960px) {
    [data-layout="ledger"] .kwb-section-card--flush .kwb-section-card-header > .kwb-filter-bar { display: contents; }
    [data-layout="ledger"] .kwb-section-card--flush .kwb-section-card-header { justify-content: flex-start; }
    [data-layout="ledger"] .kwb-filter-right { flex: 1 1 100%; max-width: none; }
    [data-layout="ledger"] .kwb-filter-search { max-width: none; }
  }
  @media (min-width: 769px) and (max-width: 960px) {
    [data-layout="ledger"] .kwb-metric-strip .kwb-metric-card { padding-inline: var(--kw-space-3); }
    [data-layout="ledger"] .kwb-metric-note { grid-column: 1/-1; }
    [data-layout="ledger"] :is(.kwb-metric-icon, .kwb-metric-volumes) { grid-area: 1 / 2 / 3; width: 36px; }
    [data-layout="ledger"] .kwb-metric-progress { grid-row: 1 / 3; }
    [data-layout="ledger"] .kwb-metric-card:has(.kwb-metric-progress) .kwb-metric-value {
      font-size: var(--kw-text-xl);
    }
    [data-layout="ledger"] .kwb-metric-orbit { width: 56px; }
    .kwb-orbit-reading { font-size: var(--kw-text-sm); }
  }
  @media (max-width: 768px) {
    [data-layout="ledger"] .kwb-metric-strip .kwb-metric-card { min-height: 100px; padding-block: var(--kw-space-3); }
    [data-layout="ledger"] .kwb-metric-card:nth-child(3)::before { display: none; }
    [data-layout="ledger"] .kwb-filter-right { max-width: none; flex: 1 1 100%; }
    [data-layout="ledger"] .kwb-section-card--flush .kwb-section-card-header { padding: var(--kw-space-4); }
    [data-layout="ledger"] .kwb-page-title-line { gap: var(--kw-space-1) var(--kw-space-2); }
    [data-layout="ledger"] .kwb-filter-chip { padding-inline: var(--kw-space-3); }
    [data-layout="ledger"] .kwb-topbar { padding-inline: var(--kw-space-4); }
  }
  @container kwb-ledger (width >= 728px) and (width <= 904px) {
    [data-layout="ledger"] .kwb-table--records :is(.kwb-th, .kwb-td):last-child { width: 126px; padding-right: var(--kw-space-2); }
    [data-layout="ledger"] .kwb-table--records :is(.kwb-th, .kwb-td):first-child { width: 110px; }
    [data-layout="ledger"] .kwb-table--records .kwb-th:nth-child(3):not(:last-child) { width: 112px; }
    [data-layout="ledger"] .kwb-table--records .kwb-th:nth-child(4):nth-last-child(3) { width: 111px; }
    [data-layout="ledger"] .kwb-table--records .kwb-td:not(.kwb-td--compact) { padding-block: var(--kw-space-2); }
    [data-layout="ledger"] .kwb-ledger-cell { text-wrap: pretty; }
    [data-layout="ledger"] .kwb-ledger-cell-secondary { text-wrap: balance; }
    [data-layout="ledger"] .kwb-td .kwb-badge:not(.kwb-badge--lock) { padding-inline: 6px; gap: 4px; }
  }
  @container kwb-ledger (width < 728px) {
    [data-layout="ledger"] .kwb-table--records .kwb-tr .kwb-td { padding: 0; }
    [data-layout="ledger"] .kwb-table--records .kwb-tr { padding-block: var(--kw-space-4); gap: var(--kw-space-2); }
    [data-layout="ledger"] .kwb-table--records .kwb-tr .kwb-td:first-child .kwb-ledger-cell {
      display: flex; flex-wrap: wrap; gap: 2px var(--kw-space-2);
    }
    [data-layout="ledger"] .kwb-table--records .kwb-td:nth-last-child(2) { align-self: start; }
    [data-layout="ledger"] .kwb-table--records .kwb-tr .kwb-td:nth-child(2) { text-wrap: balance; }
  }
  @media (max-width: 480px) {
    [data-layout="ledger"] .kwb-metric-strip .kwb-metric-card {
      grid-template-columns: minmax(0, 1fr) auto; gap: 0 var(--kw-space-2); min-height: 0;
      padding: var(--kw-space-2) var(--kw-space-4);
    }
    [data-layout="ledger"] .kwb-metric-strip .kwb-metric-card:first-child {
      grid-template-columns: minmax(0, 1fr) auto; gap: 2px var(--kw-space-3);
      padding-block: var(--kw-space-3);
    }
    [data-layout="ledger"] .kwb-metric-card:nth-child(n+3)::before { display: none; }
    [data-layout="ledger"] .kwb-metric-card .kwb-metric-header { grid-area: 1 / 1; }
    [data-layout="ledger"] .kwb-metric-note { grid-area: 2 / 1; }
    [data-layout="ledger"] .kwb-metric-card .kwb-metric-value { grid-area: 1 / 2 / 3; text-align: right; }
    [data-layout="ledger"] .kwb-metric-orbit { width: 60px; }
    /* Leave the second column to the ring, including supplied progress on a plain reading. */
    [data-layout="ledger"] .kwb-metric-card:has(.kwb-metric-progress) .kwb-metric-value {
      grid-area: 2 / 1; text-align: left;
    }
    [data-layout="ledger"] .kwb-metric-card:has(.kwb-metric-progress) .kwb-metric-note:not(.kwb-ratio-value) {
      grid-area: 3 / 1;
    }
    [data-layout="ledger"] .kwb-metric-card .kwb-ratio-value { font-size: var(--kw-text-xl); }
    .kwb-ratio-value span { font-size: var(--kw-text-lg); }
    [data-layout="ledger"] :is(.kwb-metric-icon, .kwb-metric-volumes) { display: none; }
    [data-layout="ledger"] .kwb-assembly-stage { gap: var(--kw-space-4); }
    [data-layout="ledger"] .kwb-page-title-line .kwb-badge--muted { padding: 0; background: none; }
    [data-layout="ledger"] .kwb-page-actions .kwb-btn { padding-inline: var(--kw-space-3); }
    [data-layout="ledger"] .kwb-td .kwb-badge:not(.kwb-badge--lock) { padding-inline: 6px; gap: 4px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .kwb-shell *, .kwb-shell *::before, .kwb-shell *::after,
    .kwb-assembly-stage *, .kwb-assembly-stage *::before, .kwb-assembly-stage *::after {
      animation-duration: 0.01ms;
      animation-iteration-count: 1;
      transition-duration: 0.01ms;
    }
  }

  [data-reduced-motion="true"] .kwb-shell *,
  [data-reduced-motion="true"] .kwb-assembly-stage * {
    animation-duration: 0.01ms;
    animation-iteration-count: 1;
    transition-duration: 0.01ms;
  }
}
`;

/**
 * 组合官方 3×2 冻结皮肤 Token CSS 与 EU 基线组件 .kwb-* 隔离样式表。
 */
export function buildEu3BaselineFullCss(options: RenderFrozenSkinsCssOptions = {}): string {
  return `${renderFrozenSkinsCss(options)}\n\n${EU3_BASELINE_CSS}`;
}
