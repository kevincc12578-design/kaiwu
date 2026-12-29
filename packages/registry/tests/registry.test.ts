import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ArtDirectionRecipeSchema,
  ComponentManifestSchema,
  DEFAULT_FORBIDDEN_PHRASES,
  type ComponentManifest,
} from '@kaiwu/core-contracts';
import {
  ART_DIRECTION_RECIPES,
  AURORA_STYLES_CSS,
  AURORA_TOKENS_REQUIRED,
  ATELIER_STYLES_CSS,
  ATELIER_TOKENS_REQUIRED,
  KINETIX_STYLES_CSS,
  KINETIX_TOKENS_REQUIRED,
  AETHER_STYLES_CSS,
  AETHER_TOKENS_REQUIRED,
  SCROLLTIDE_STYLES_CSS,
  SCROLLTIDE_TOKENS_REQUIRED,
  UI_MOMENTS_STYLES_CSS,
  UI_MOMENTS_TOKENS_REQUIRED,
  LINEAR_STYLES_CSS,
  LINEAR_TOKENS_REQUIRED,
  SCREEN_STUDIO_STYLES_CSS,
  SCREEN_STUDIO_TOKENS_REQUIRED,
  FAMILY_STYLES_CSS,
  FAMILY_TOKENS_REQUIRED,
  POOLSUITE_STYLES_CSS,
  POOLSUITE_TOKENS_REQUIRED,
  AXIOM_STYLES_CSS,
  AXIOM_TOKENS_REQUIRED,
  RESEND_STYLES_CSS,
  RESEND_TOKENS_REQUIRED,
  RAYCAST_STYLES_CSS,
  RAYCAST_TOKENS_REQUIRED,
  NOTHING_STYLES_CSS,
  NOTHING_TOKENS_REQUIRED,
  RAUNO_STYLES_CSS,
  RAUNO_TOKENS_REQUIRED,
  AMIE_STYLES_CSS,
  AMIE_TOKENS_REQUIRED,
  WEEKSYNC_STYLES_CSS,
  WEEKSYNC_TOKENS_REQUIRED,
  DAYLIGHT_STYLES_CSS,
  DAYLIGHT_TOKENS_REQUIRED,
  KNOB_STYLES_CSS,
  KNOB_TOKENS_REQUIRED,
  NOGOOD_STYLES_CSS,
  NOGOOD_TOKENS_REQUIRED,
  FLUXBEAM_STYLES_CSS,
  FLUXBEAM_TOKENS_REQUIRED,
  DATA_CHARTS_STYLES_CSS,
  DATA_CHARTS_TOKENS_REQUIRED,
  LIVE_ACTIVITIES_STYLES_CSS,
  LIVE_ACTIVITIES_TOKENS_REQUIRED,
  CODE_XR_STYLES_CSS,
  COMPONENT_EXPORTS,
  DependencyGanttBoard,
  EDITH_STYLES_CSS,
  EDITH_TOKENS_REQUIRED,
  EdithSwarmMonitor,
  ExactGlyphReel,
  HAVEN_STYLES_CSS,
  IndustrialKineticLoaders,
  KINETIC_GALLERY_TOKENS_REQUIRED,
  KINETIC_LOADERS_GALLERY_STYLES_CSS,
  KINETIC_LOADER_MODELS,
  KineticLoadersGallery,
  QUADRUPOLE_STYLES_CSS,
  QUADRUPOLE_TOKENS_REQUIRED,
  QuadrupoleFieldStage,
  REFRACT_STYLES_CSS,
  REGISTRY_MANIFESTS,
  RoundedStackedBars,
  SELF_CONTAINED_SHELL_IDS,
  SHELL_STYLE_BUNDLES,
  SegmentedArcGauge,
  SinglePassWebgl2Stage,
  TALMO_INITIAL_SESSIONS,
  TALMO_PEOPLE,
  TALMO_STYLES_CSS,
  TALMO_TOKENS_REQUIRED,
  TalmoStudioWorkspace,
  VELTRIX_COLOR_PROPERTIES,
  VELTRIX_MOVEMENTS,
  VELTRIX_PALETTES,
  VELTRIX_STYLES_CSS,
  VELTRIX_THEME_MODES,
  VELTRIX_TOKENS_REQUIRED,
  VeltrixRevenueDashboard,
  applyCascadingShift,
  buildVeltrixThemeCss,
  collectRelatedChain,
  computeGanttLayout,
  computePipelineArcs,
  computeRevenueMixColumns,
  computeSegmentedArcs,
  createGanttHistory,
  exportLoaderCssKeyframes,
  filterMovements,
  generateRecipeCss,
  getComponentManifest,
  getComponentSourceFiles,
  getShellStyleBundle,
  playFlipFromRects,
  pushGanttHistory,
  redoGanttHistory,
  searchRegistry,
  undoGanttHistory,
} from '../src/index.js';
import { buildFilteredCsv } from '../src/components/filter-table-panel/index.js';

const EXPECTED_IDS = [
  '@kaiwu/command-palette',
  '@kaiwu/data-metric-card',
  '@kaiwu/filter-table-panel',
  '@kaiwu/kinetic-micro-pack',
  '@kaiwu/halo-gain-dial',
  '@kaiwu/magnetic-folder-card',
  '@kaiwu/lifting-bookmark-deck',
  '@kaiwu/cylinder-3d-carousel',
  '@kaiwu/synced-prism-stage',
  '@kaiwu/scroll-story-hero',
  '@kaiwu/bento-reveal-grid',
  '@kaiwu/adaptive-workbench-shell',
  '@kaiwu/veltrix-revenue-dashboard',
  '@kaiwu/exact-glyph-reel',
  '@kaiwu/segmented-arc-gauge',
  '@kaiwu/rounded-stacked-bars',
  '@kaiwu/dependency-gantt-board',
  '@kaiwu/industrial-kinetic-loaders',
  '@kaiwu/single-pass-webgl2-stage',
  '@kaiwu/talmo-studio-workspace',
  '@kaiwu/edith-swarm-monitor',
  '@kaiwu/quadrupole-field-stage',
  '@kaiwu/kinetic-loaders-gallery',
  '@kaiwu/refractive-glass-dock',
  '@kaiwu/code-xr-workspace',
  '@kaiwu/haven-admin-workspace',
  '@kaiwu/refract-crm-workspace',
  '@kaiwu/defined-aurora-stage',
  '@kaiwu/atelier-os-workspace',
  '@kaiwu/kinetix-compute-studio',
  '@kaiwu/aether-spatial-editorial',
  '@kaiwu/scrolltide-tactile-studio',
  '@kaiwu/ui-moments-matrix',
  '@kaiwu/linear-issue-workspace',
  '@kaiwu/screen-studio-editor',
  '@kaiwu/family-wallet-workspace',
  '@kaiwu/poolsuite-retro-desktop',
  '@kaiwu/axiom-telemetry-hud',
  '@kaiwu/resend-dev-console',
  '@kaiwu/raycast-command-hud',
  '@kaiwu/nothing-dot-hud',
  '@kaiwu/rauno-craft-lab',
  '@kaiwu/amie-collab-workspace',
  '@kaiwu/weeksync-paper-workspace',
  '@kaiwu/daylight-eink-workspace',
  '@kaiwu/knob-hardware-showcase',
  '@kaiwu/nogood-brutal-site',
  '@kaiwu/fluxbeam-kinetix-workspace',
  '@kaiwu/data-charts-gallery',
  '@kaiwu/live-activities-wall',
  '@kaiwu/morph-action-button',
  '@kaiwu/blur-text-morph',
  '@kaiwu/onboarding-checklist',
  '@kaiwu/otp-morph-input',
  '@kaiwu/sdk-code-switcher',
  '@kaiwu/inline-stack-confirm',
  '@kaiwu/commute-route-switcher',
  '@kaiwu/holographic-checkout-card',
  '@kaiwu/cover-drop-importer',
  '@kaiwu/weather-curve-scrubber',
  '@kaiwu/fluid-accordion',
  '@kaiwu/subscription-pause-picker',
  '@kaiwu/tab-group-bar',
  '@kaiwu/breadcrumb-file-explorer',
  '@kaiwu/ai-stream-citations',
  '@kaiwu/secret-key-mask-row',
  '@kaiwu/frosted-folder-archive',
  '@kaiwu/inline-rewrite-draft',
  '@kaiwu/mo-revenue-trend',
  '@kaiwu/mo-metric-grid',
  '@kaiwu/mo-agenda',
  '@kaiwu/mo-target-bars',
  '@kaiwu/mo-pipeline',
  '@kaiwu/mo-seller-ranking',
  '@kaiwu/mo-deal-editor',
  '@kaiwu/sculpt-card-stack',
  '@kaiwu/sculpt-score-dial',
  '@kaiwu/sculpt-factor-grid',
  '@kaiwu/sculpt-score-growth',
  '@kaiwu/sculpt-balance',
  '@kaiwu/sculpt-offers',
  '@kaiwu/sculpt-utilization',
  '@kaiwu/studio-glass-nav',
  '@kaiwu/studio-space-switcher',
  '@kaiwu/studio-command-search',
  '@kaiwu/studio-project-grid',
  '@kaiwu/studio-activity-feed',
  '@kaiwu/studio-metric-strip',
] as const;

const EDITH_EU_IDS = [
  'eu_L0_ed_monitor',
  'eu_L1_ed_topbar',
  'eu_L2_ed_brand',
  'eu_L2_ed_view_tabs',
  'eu_L2_ed_search',
  'eu_L2_ed_stream_toggle',
  'eu_L2_ed_inspect_btn',
  'eu_L1_ed_stage',
  'eu_L2_ed_channel_panel',
  'eu_L2_ed_channel_filter',
  'eu_L2_ed_channel_list',
  'eu_L2_ed_primary_stage',
  'eu_L2_ed_trace_feed',
  'eu_L2_ed_metrics_dock',
  'eu_L2_ed_telemetry_reel',
  'eu_L1_ed_footer',
  'eu_L1_ed_inspector',
] as const;

const QUADRUPOLE_EU_IDS = [
  'eu_L0_qp_site',
  'eu_L1_qp_hud',
  'eu_L2_qp_brand',
  'eu_L2_qp_tier_toggle',
  'eu_L2_qp_theme_toggle',
  'eu_L2_qp_spec_trigger',
  'eu_L1_qp_main',
  'eu_L2_qp_webgl_stage',
  'eu_L2_qp_fallback_stage',
  'eu_L2_qp_ch_hero',
  'eu_L3_qp_hero_aperture',
  'eu_L2_qp_ch_tuning',
  'eu_L3_qp_tuning_console',
  'eu_L3_qp_preset_readout',
  'eu_L2_qp_ch_proxy',
  'eu_L3_qp_proxy_viewport',
  'eu_L3_qp_flux_reel',
  'eu_L2_qp_ch_monograph',
  'eu_L3_qp_spec_matrix',
  'eu_L1_qp_spec_dialog',
] as const;

const KINETIC_GALLERY_EU_IDS = [
  'eu_L0_kl_gallery',
  'eu_L1_kl_header',
  'eu_L2_kl_brand',
  'eu_L2_kl_layout_tabs',
  'eu_L2_kl_theme_btn',
  'eu_L1_kl_clockbar',
  'eu_L2_kl_category_filter',
  'eu_L2_kl_speed_control',
  'eu_L2_kl_still_toggle',
  'eu_L1_kl_catalog',
  'eu_L2_kl_group_mechanics',
  'eu_L2_kl_group_dynamics',
  'eu_L2_kl_group_signals',
  'eu_L1_kl_footer',
  'eu_L1_kl_inspector',
] as const;

const VELTRIX_EU_IDS = [
  'eu_L0_vx_workspace',
  'eu_L1_vx_topbar',
  'eu_L2_vx_brand',
  'eu_L2_vx_nav',
  'eu_L2_vx_range_tabs',
  'eu_L2_vx_search',
  'eu_L2_vx_customize_btn',
  'eu_L1_vx_dashboard',
  'eu_L2_vx_kpi_primary',
  'eu_L2_vx_targets',
  'eu_L2_vx_hero_mrr',
  'eu_L2_vx_pipeline',
  'eu_L2_vx_revenue_mix',
  'eu_L2_vx_movements',
  'eu_L2_vx_nrr',
  'eu_L1_vx_customize_dialog',
  'eu_L1_vx_toast',
] as const;

const TALMO_EU_IDS = [
  'eu_L0_tm_workspace',
  'eu_L1_tm_header',
  'eu_L2_tm_brand',
  'eu_L2_tm_view_tabs',
  'eu_L2_tm_search',
  'eu_L2_tm_theme_toggle',
  'eu_L2_tm_book_trigger',
  'eu_L1_tm_stage',
  'eu_L2_tm_kpi_strip',
  'eu_L2_tm_planner_board',
  'eu_L2_tm_next_up',
  'eu_L2_tm_reports_panel',
  'eu_L1_tm_toast',
  'eu_L1_tm_book_dialog',
] as const;

function buildExtremeParams(
  manifest: ComponentManifest,
  preset: 'min' | 'default' | 'max',
): Record<string, number | string | boolean> {
  const params: Record<string, number | string | boolean> = {};
  for (const ctrl of manifest.controls) {
    if (preset === 'default') {
      params[ctrl.key] = ctrl.defaultValue;
    } else if (ctrl.type === 'range') {
      params[ctrl.key] = preset === 'min' ? (ctrl.min ?? 0) : (ctrl.max ?? 1);
    } else if (ctrl.type === 'boolean') {
      params[ctrl.key] = preset === 'max';
    } else if (ctrl.type === 'select' && ctrl.options && ctrl.options.length > 0) {
      params[ctrl.key] =
        preset === 'min' ? ctrl.options[0]! : ctrl.options[ctrl.options.length - 1]!;
    } else {
      params[ctrl.key] = ctrl.defaultValue;
    }
  }
  return params;
}

describe('@kaiwu/registry', () => {
  it('registers all 88 living components passing ComponentManifestSchema', () => {
    expect(REGISTRY_MANIFESTS).toHaveLength(88);
    expect(REGISTRY_MANIFESTS.filter(row => !row.sourceWorkId)).toHaveLength(68);
    expect(REGISTRY_MANIFESTS.filter(row => row.sourceWorkId)).toHaveLength(20);
    const ids = REGISTRY_MANIFESTS.map((m) => m.id);
    expect(new Set(ids).size).toBe(88);
    expect(Object.keys(COMPONENT_EXPORTS).sort()).toEqual([...EXPECTED_IDS].sort());
    for (const expectedId of EXPECTED_IDS) {
      expect(ids).toContain(expectedId);
      const manifest = getComponentManifest(expectedId);
      expect(manifest).toBeDefined();
      expect(() => ComponentManifestSchema.parse(manifest)).not.toThrow();
      expect(COMPONENT_EXPORTS[expectedId]).toBeTypeOf('function');
      expect(Object.keys(manifest!.physicsPresets).sort()).toEqual([
        'heavy-glass',
        'silk',
        'snappy',
      ]);
    }
  });

  it('validates both art direction recipes against SPEC_00 exact hex palette and covers all tokensRequired', () => {
    const pro = ArtDirectionRecipeSchema.parse(ART_DIRECTION_RECIPES['pro-workbench']);
    const tactile = ArtDirectionRecipeSchema.parse(ART_DIRECTION_RECIPES['tactile-editorial']);

    expect(pro.modes.light['--kw-bg']).toBe('#F6F4EF');
    expect(pro.modes.light['--kw-accent']).toBe('#C84B31');
    expect(pro.modes.dark['--kw-bg']).toBe('#0E1014');
    expect(pro.modes.dark['--kw-accent']).toBe('#E8684A');
    expect(tactile.modes.dark['--kw-bg']).toBe('#090B10');
    expect(tactile.modes.dark['--kw-accent']).toBe('#3B82F6');
    expect(tactile.modes.light['--kw-bg']).toBe('#F2F4F8');
    expect(tactile.modes.light['--kw-accent']).toBe('#2563EB');

    for (const manifest of REGISTRY_MANIFESTS) {
      for (const token of manifest.tokensRequired) {
        expect(pro.modes.light[token], `${manifest.id} missing ${token} in pro light`).toBeDefined();
        expect(pro.modes.dark[token], `${manifest.id} missing ${token} in pro dark`).toBeDefined();
        expect(tactile.modes.light[token], `${manifest.id} missing ${token} in tactile light`).toBeDefined();
        expect(tactile.modes.dark[token], `${manifest.id} missing ${token} in tactile dark`).toBeDefined();
      }
    }

    const css = generateRecipeCss('pro-workbench', 'light');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('--kw-bg: #F6F4EF;');
  });

  it('renders all 88 components across min/default/max slider extremes with data-eu-id, zero forbidden microcopy, and zero external links', () => {
    for (const manifest of REGISTRY_MANIFESTS) {
      const Component = COMPONENT_EXPORTS[manifest.id]!;
      for (const preset of ['min', 'default', 'max'] as const) {
        const params = buildExtremeParams(manifest, preset);
        const euId = `eu_test_${manifest.slug}_${preset}`;
        const html = renderToStaticMarkup(
          React.createElement(Component, { ...params, euId }),
        );
        expect(html).toContain(`data-eu-id="${euId}"`);
        const withoutSvgXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
        expect(withoutSvgXmlns).not.toMatch(/https?:\/\//i);
        for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
          expect(html, `${manifest.id} (${preset}) leaked forbidden phrase "${phrase}"`).not.toContain(phrase);
        }
      }
    }
  }, 45_000);

  it('exports generalized shell style bundles and self-contained shell metadata for all 31 v36-dual flagships', () => {
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/veltrix-revenue-dashboard')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/talmo-studio-workspace')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/edith-swarm-monitor')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/quadrupole-field-stage')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/kinetic-loaders-gallery')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/code-xr-workspace')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/haven-admin-workspace')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.has('@kaiwu/refract-crm-workspace')).toBe(true);
    expect(SELF_CONTAINED_SHELL_IDS.size).toBe(31);
    expect(Object.keys(SHELL_STYLE_BUNDLES).sort()).toEqual([...SELF_CONTAINED_SHELL_IDS].sort());

    expect(SHELL_STYLE_BUNDLES['@kaiwu/veltrix-revenue-dashboard']).toBe(VELTRIX_STYLES_CSS);
    expect(SHELL_STYLE_BUNDLES['@kaiwu/talmo-studio-workspace']).toBe(TALMO_STYLES_CSS);
    expect(SHELL_STYLE_BUNDLES['@kaiwu/edith-swarm-monitor']).toBe(EDITH_STYLES_CSS);
    expect(SHELL_STYLE_BUNDLES['@kaiwu/quadrupole-field-stage']).toBe(QUADRUPOLE_STYLES_CSS);
    expect(SHELL_STYLE_BUNDLES['@kaiwu/kinetic-loaders-gallery']).toBe(KINETIC_LOADERS_GALLERY_STYLES_CSS);

    const vxBundle = getShellStyleBundle('veltrix-revenue-dashboard');
    expect(vxBundle?.componentId).toBe('@kaiwu/veltrix-revenue-dashboard');
    expect(vxBundle?.styleId).toBe('kaiwu-veltrix-styles');
    expect(vxBundle?.styleFilename).toBe('veltrix.css');
    expect(vxBundle?.layered).toBe(true);
    expect(vxBundle?.defaultHtmlAttrs['data-theme']).toBe('dark');

    const tmBundle = getShellStyleBundle('@kaiwu/talmo-studio-workspace');
    expect(tmBundle?.componentId).toBe('@kaiwu/talmo-studio-workspace');
    expect(tmBundle?.styleId).toBe('kaiwu-talmo-styles');
    expect(tmBundle?.styleFilename).toBe('talmo.css');
    expect(tmBundle?.layered).toBe(true);
    expect(tmBundle?.defaultHtmlAttrs['data-theme']).toBe('light');
    expect(tmBundle?.defaultHtmlAttrs['data-palette']).toBe('studio-sage');

    const edBundle = getShellStyleBundle('@kaiwu/edith-swarm-monitor');
    expect(edBundle?.componentId).toBe('@kaiwu/edith-swarm-monitor');
    expect(edBundle?.styleId).toBe('kaiwu-edith-styles');
    expect(edBundle?.styleFilename).toBe('edith.css');
    expect(edBundle?.layered).toBe(true);
    expect(edBundle?.defaultHtmlAttrs['data-theme']).toBe('dark');
    expect(edBundle?.defaultHtmlAttrs['data-palette']).toBe('obsidian-emerald');

    const qpBundle = getShellStyleBundle('@kaiwu/quadrupole-field-stage');
    expect(qpBundle?.componentId).toBe('@kaiwu/quadrupole-field-stage');
    expect(qpBundle?.styleId).toBe('kaiwu-quadrupole-styles');
    expect(qpBundle?.styleFilename).toBe('quadrupole.css');
    expect(qpBundle?.layered).toBe(true);
    expect(qpBundle?.defaultHtmlAttrs['data-theme']).toBe('dark');
    expect(qpBundle?.defaultHtmlAttrs['data-palette']).toBe('auroral-cyan');

    const klBundle = getShellStyleBundle('@kaiwu/kinetic-loaders-gallery');
    expect(klBundle?.componentId).toBe('@kaiwu/kinetic-loaders-gallery');
    expect(klBundle?.styleId).toBe('kaiwu-kinetic-loaders-styles');
    expect(klBundle?.styleFilename).toBe('kinetic-loaders.css');
    expect(klBundle?.layered).toBe(true);
    expect(klBundle?.defaultHtmlAttrs['data-theme']).toBe('light');
    expect(klBundle?.defaultHtmlAttrs['data-palette']).toBe('swiss-paper');

    const htmlAttrMap = { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' };
    expect(getShellStyleBundle('@kaiwu/code-xr-workspace')).toEqual({
      componentId: '@kaiwu/code-xr-workspace',
      styleId: 'kaiwu-code-xr-styles',
      styleFilename: 'code-xr.css',
      css: CODE_XR_STYLES_CSS,
      layered: true,
      htmlLang: 'zh-CN',
      htmlAttrMap,
      defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'terracotta-glass', 'data-layout': 'studio' },
    });
    expect(getShellStyleBundle('@kaiwu/haven-admin-workspace')).toEqual({
      componentId: '@kaiwu/haven-admin-workspace',
      styleId: 'kaiwu-haven-styles',
      styleFilename: 'haven.css',
      css: HAVEN_STYLES_CSS,
      layered: true,
      htmlLang: 'en',
      htmlAttrMap,
      defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'glacier-glass', 'data-layout': 'bento' },
    });
    expect(getShellStyleBundle('@kaiwu/refract-crm-workspace')).toEqual({
      componentId: '@kaiwu/refract-crm-workspace',
      styleId: 'kaiwu-refract-styles',
      styleFilename: 'refract.css',
      css: REFRACT_STYLES_CSS,
      layered: true,
      htmlLang: 'en',
      htmlAttrMap,
      defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'prism-amber', 'data-layout': 'pipeline' },
    });

    for (const [componentId, style, css, tokens, htmlLang, theme, palette, layout] of [
      ['@kaiwu/defined-aurora-stage', 'aurora', AURORA_STYLES_CSS, AURORA_TOKENS_REQUIRED,
        'en', 'dark', 'magnetic-aurora', 'editorial'],
      ['@kaiwu/atelier-os-workspace', 'atelier', ATELIER_STYLES_CSS, ATELIER_TOKENS_REQUIRED,
        'zh-CN', 'light', 'warm-jade', 'studio'],
      ['@kaiwu/kinetix-compute-studio', 'kinetix', KINETIX_STYLES_CSS, KINETIX_TOKENS_REQUIRED,
        'zh-CN', 'dark', 'obsidian-amber', 'telemetry'],
      ['@kaiwu/aether-spatial-editorial', 'aether', AETHER_STYLES_CSS, AETHER_TOKENS_REQUIRED,
        'zh-CN', 'dark', 'obsidian-titanium', 'monograph'],
      ['@kaiwu/scrolltide-tactile-studio', 'scrolltide', SCROLLTIDE_STYLES_CSS, SCROLLTIDE_TOKENS_REQUIRED,
        'zh-CN', 'dark', 'studio-slate', 'gallery'],
      ['@kaiwu/ui-moments-matrix', 'ui-moments', UI_MOMENTS_STYLES_CSS, UI_MOMENTS_TOKENS_REQUIRED,
        'en', 'dark', 'oled-mono', 'matrix'],
      ['@kaiwu/linear-issue-workspace', 'linear', LINEAR_STYLES_CSS, LINEAR_TOKENS_REQUIRED,
        'en', 'dark', 'obsidian-indigo', 'split'],
      ['@kaiwu/screen-studio-editor', 'screen-studio', SCREEN_STUDIO_STYLES_CSS, SCREEN_STUDIO_TOKENS_REQUIRED,
        'en', 'dark', 'violet-cinema', 'studio'],
      ['@kaiwu/family-wallet-workspace', 'family', FAMILY_STYLES_CSS, FAMILY_TOKENS_REQUIRED,
        'en', 'light', 'sky-ceramic', 'portfolio'],
      ['@kaiwu/poolsuite-retro-desktop', 'poolsuite', POOLSUITE_STYLES_CSS, POOLSUITE_TOKENS_REQUIRED,
        'en', 'light', 'malibu-peach', 'desktop'],
      ['@kaiwu/axiom-telemetry-hud', 'axiom', AXIOM_STYLES_CSS, AXIOM_TOKENS_REQUIRED,
        'en', 'dark', 'void-ember', 'console'],
      ['@kaiwu/resend-dev-console', 'resend', RESEND_STYLES_CSS, RESEND_TOKENS_REQUIRED,
        'en', 'dark', 'oled-emerald', 'console'],
      ['@kaiwu/raycast-command-hud', 'raycast', RAYCAST_STYLES_CSS, RAYCAST_TOKENS_REQUIRED,
        'en', 'dark', 'flame-obsidian', 'command'],
      ['@kaiwu/nothing-dot-hud', 'nothing', NOTHING_STYLES_CSS, NOTHING_TOKENS_REQUIRED,
        'en', 'dark', 'nothing-red', 'matrix'],
      ['@kaiwu/rauno-craft-lab', 'rauno', RAUNO_STYLES_CSS, RAUNO_TOKENS_REQUIRED,
        'en', 'dark', 'amber-craft', 'lab'],
      ['@kaiwu/amie-collab-workspace', 'amie', AMIE_STYLES_CSS, AMIE_TOKENS_REQUIRED,
        'en', 'light', 'coral-paper', 'split'],
      ['@kaiwu/weeksync-paper-workspace', 'weeksync', WEEKSYNC_STYLES_CSS, WEEKSYNC_TOKENS_REQUIRED,
        'en', 'light', 'oat-cream', 'weeks'],
      ['@kaiwu/daylight-eink-workspace', 'daylight', DAYLIGHT_STYLES_CSS, DAYLIGHT_TOKENS_REQUIRED,
        'en', 'light', 'amber-paper', 'reader'],
      ['@kaiwu/knob-hardware-showcase', 'knob', KNOB_STYLES_CSS, KNOB_TOKENS_REQUIRED,
        'en', 'dark', 'anodized-volt', 'showcase'],
      ['@kaiwu/nogood-brutal-site', 'nogood', NOGOOD_STYLES_CSS, NOGOOD_TOKENS_REQUIRED,
        'en', 'light', 'acid-signal', 'bento'],
      ['@kaiwu/fluxbeam-kinetix-workspace', 'fluxbeam', FLUXBEAM_STYLES_CSS, FLUXBEAM_TOKENS_REQUIRED,
        'zh-CN', 'dark', 'honey-obsidian', 'split'],
      ['@kaiwu/data-charts-gallery', 'data-charts', DATA_CHARTS_STYLES_CSS, DATA_CHARTS_TOKENS_REQUIRED,
        'en', 'dark', 'midnight-spectrum', 'gallery'],
      ['@kaiwu/live-activities-wall', 'live-activities', LIVE_ACTIVITIES_STYLES_CSS, LIVE_ACTIVITIES_TOKENS_REQUIRED,
        'en', 'dark', 'oled-signal', 'wall'],
    ] as const) {
      expect(SELF_CONTAINED_SHELL_IDS.has(componentId)).toBe(true);
      expect(new Set<string>(tokens).size).toBe(20);
      expect(getShellStyleBundle(componentId)).toEqual({
        componentId, styleId: `kaiwu-${style}-styles`, styleFilename: `${style}.css`,
        css, layered: true, htmlLang, htmlAttrMap,
        defaultHtmlAttrs: { 'data-theme': theme, 'data-palette': palette, 'data-layout': layout },
      });
    }

    expect(getShellStyleBundle('@kaiwu/data-metric-card')).toBeUndefined();
  });

  it('exports complete source trees with recursive sibling deps, inlined engines, and zero @kaiwu/* runtime imports', async () => {
    const tactile = searchRegistry({ category: 'tactile-3d' });
    expect(tactile.filter(item => !item.sourceWorkId)).toHaveLength(9);
    expect(tactile.filter(item => item.sourceWorkId)).toHaveLength(4);
    expect(searchRegistry({ spatialTier: 'DOM_SYNCED_3D' }).map((m) => m.id)).toEqual([
      '@kaiwu/synced-prism-stage',
      '@kaiwu/single-pass-webgl2-stage',
      '@kaiwu/quadrupole-field-stage',
      '@kaiwu/defined-aurora-stage',
      '@kaiwu/aether-spatial-editorial',
    ]);
    expect(searchRegistry({ q: 'halo' }).map((m) => m.id)).toEqual(['@kaiwu/halo-gain-dial']);
    expect(searchRegistry({ q: 'veltrix' }).map((m) => m.id)).toEqual([
      '@kaiwu/veltrix-revenue-dashboard',
    ]);
    expect(searchRegistry({ q: 'talmo' }).map((m) => m.id)).toEqual([
      '@kaiwu/talmo-studio-workspace',
    ]);
    expect(searchRegistry({ q: 'edith' }).map((m) => m.id)).toEqual([
      '@kaiwu/edith-swarm-monitor',
    ]);
    expect(searchRegistry({ q: 'quadrupole' }).map((m) => m.id)).toEqual([
      '@kaiwu/quadrupole-field-stage',
    ]);
    expect(searchRegistry({ q: 'kinetic-loaders-gallery' }).map((m) => m.id)).toEqual([
      '@kaiwu/kinetic-loaders-gallery',
    ]);

    const prismFiles = await getComponentSourceFiles('@kaiwu/synced-prism-stage');
    const prismPaths = prismFiles.map((f) => f.path);
    expect(prismPaths).toContain('components/synced-prism-stage/index.tsx');
    expect(prismPaths).toContain('shared/hooks.ts');
    expect(prismPaths).toContain('shared/webgl-singleton.ts');

    const webgl2Files = await getComponentSourceFiles('@kaiwu/single-pass-webgl2-stage');
    expect(webgl2Files.map((f) => f.path)).toContain('shared/webgl-singleton.ts');

    const veltrixFiles = await getComponentSourceFiles('@kaiwu/veltrix-revenue-dashboard');
    const veltrixPaths = veltrixFiles.map((f) => f.path);
    expect(veltrixPaths).toContain('components/veltrix-revenue-dashboard/index.tsx');
    expect(veltrixPaths).toContain('components/veltrix-revenue-dashboard/VeltrixCharts.tsx');
    expect(veltrixPaths).toContain('components/segmented-arc-gauge/index.tsx');
    expect(veltrixPaths).toContain('components/rounded-stacked-bars/index.tsx');
    expect(veltrixPaths).toContain('internal/theme-engine.ts');
    expect(veltrixPaths).toContain('internal/layout-engine.ts');
    expect(veltrixPaths).toContain('internal/veltrix-metrics.ts');
    expect(veltrixPaths).toContain('engines/theme-engine.ts');
    expect(veltrixPaths).toContain('engines/layout-engine.ts');
    expect(veltrixPaths).toContain('shared/hooks.ts');

    const talmoFiles = await getComponentSourceFiles('@kaiwu/talmo-studio-workspace');
    const talmoPaths = talmoFiles.map((f) => f.path);
    expect(talmoPaths).toContain('components/talmo-studio-workspace/index.tsx');
    expect(talmoPaths).toContain('components/talmo-studio-workspace/talmo-theme.ts');
    expect(talmoPaths).toContain('components/talmo-studio-workspace/styles.ts');
    expect(talmoPaths).toContain('components/dependency-gantt-board/index.tsx');
    expect(talmoPaths).toContain('components/dependency-gantt-board/gantt-engine.ts');
    expect(talmoPaths).toContain('engines/theme-engine.ts');
    expect(talmoPaths).toContain('engines/layout-engine.ts');
    expect(talmoPaths).toContain('shared/hooks.ts');

    const edithFiles = await getComponentSourceFiles('@kaiwu/edith-swarm-monitor');
    const edithPaths = edithFiles.map((f) => f.path);
    expect(edithPaths).toContain('components/edith-swarm-monitor/index.tsx');
    expect(edithPaths).toContain('components/edith-swarm-monitor/EdithTraceInspector.tsx');
    expect(edithPaths).toContain('components/exact-glyph-reel/index.tsx');
    expect(edithPaths).toContain('engines/theme-engine.ts');
    expect(edithPaths).toContain('engines/layout-engine.ts');
    expect(edithPaths).toContain('lib/semantic-content-payload.ts');

    const quadrupoleFiles = await getComponentSourceFiles('@kaiwu/quadrupole-field-stage');
    const quadrupolePaths = quadrupoleFiles.map((f) => f.path);
    expect(quadrupolePaths).toContain('components/quadrupole-field-stage/index.tsx');
    expect(quadrupolePaths).toContain('components/quadrupole-field-stage/quadrupole-webgl.ts');
    expect(quadrupolePaths).toContain('components/exact-glyph-reel/index.tsx');
    expect(quadrupolePaths).toContain('shared/webgl-singleton.ts');
    expect(quadrupolePaths).toContain('engines/theme-engine.ts');
    expect(quadrupolePaths).toContain('engines/layout-engine.ts');

    const kineticFiles = await getComponentSourceFiles('@kaiwu/kinetic-loaders-gallery');
    const kineticPaths = kineticFiles.map((f) => f.path);
    expect(kineticPaths).toContain('components/kinetic-loaders-gallery/index.tsx');
    expect(kineticPaths).toContain('components/kinetic-loaders-gallery/KineticInspectorDrawer.tsx');
    expect(kineticPaths).toContain('components/industrial-kinetic-loaders/index.tsx');
    expect(kineticPaths).toContain('engines/theme-engine.ts');
    expect(kineticPaths).toContain('engines/layout-engine.ts');
    expect(kineticPaths).toContain('lib/semantic-content-payload.ts');

    for (const file of [
      ...prismFiles,
      ...webgl2Files,
      ...veltrixFiles,
      ...talmoFiles,
      ...edithFiles,
      ...quadrupoleFiles,
      ...kineticFiles,
    ]) {
      for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
        expect(file.content).not.toContain(phrase);
      }
      if (!file.path.endsWith('/manifest.ts')) {
        expect(file.content, `${file.path} leaked workspace import`).not.toMatch(
          /from\s+['"]@kaiwu\//,
        );
      }
    }
  });

  it('validates Veltrix pure TS engines, 5-layer cascade CSS, 17 EU bindings, and LOCKED regions', () => {
    expect(VELTRIX_COLOR_PROPERTIES).toHaveLength(9);
    expect(VELTRIX_TOKENS_REQUIRED).toContain('--vx-bg');
    expect(VELTRIX_TOKENS_REQUIRED).toContain('--vx-hero-from');
    expect(VELTRIX_PALETTES.ember.heroFrom).toBe('#EAB089');
    expect(VELTRIX_PALETTES.glacier.heroFrom).toBe('#8BC0F5');
    expect(VELTRIX_PALETTES.mint.heroFrom).toBe('#7EE2BA');
    expect(VELTRIX_PALETTES.lilac.heroFrom).toBe('#C9A4F5');
    expect(VELTRIX_PALETTES.graphite.heroFrom).toBe('#B8CE8A');
    expect(VELTRIX_THEME_MODES.dark.bg).toBe('#07080A');
    expect(VELTRIX_THEME_MODES.light.bg).toBe('#F3F2EE');

    const themeCss = buildVeltrixThemeCss();
    expect(themeCss).toContain('@layer tokens {');
    expect(themeCss).toContain('@property --vx-hero-from');
    expect(themeCss).toContain('html[data-palette="ember"]');
    expect(themeCss).toContain('html[data-theme="light"]');
    expect(themeCss).toContain('html[data-theme="light"][data-palette="ember"]');
    expect(themeCss).not.toMatch(/!important/i);

    expect(VELTRIX_STYLES_CSS).toContain(
      '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
    );
    expect(VELTRIX_STYLES_CSS).toContain('@layer locked-eu-guard {');
    expect(VELTRIX_STYLES_CSS).toContain('[data-eu-mutable="LOCKED"]');
    expect(VELTRIX_STYLES_CSS).toContain('@media (prefers-reduced-motion: reduce)');
    expect(VELTRIX_STYLES_CSS).toContain('html[data-reduced-motion="true"]');
    expect(VELTRIX_STYLES_CSS).not.toMatch(/!important/i);

    const arcs = computePipelineArcs([
      { label: 'Discovery', share: 48 },
      { label: 'Evaluation', share: 26 },
      { label: 'Proposal', share: 16 },
      { label: 'Closed won', share: 10 },
    ]);
    expect(arcs).toHaveLength(4);
    expect(arcs[0]!.percentageText).toBe('48%');
    expect(arcs[0]!.dashoffset).toBe('0');

    expect(computeRevenueMixColumns(6, '30D')).toHaveLength(6);
    expect(computeRevenueMixColumns(12, '90D')).toHaveLength(12);

    const churnOnly = filterMovements(VELTRIX_MOVEMENTS, { filter: 'churn', query: '' });
    expect(churnOnly.count).toBe(2);
    expect(churnOnly.netTotal).toBe(-1700);
    expect(churnOnly.isFiltered).toBe(true);

    const searchMatch = filterMovements(VELTRIX_MOVEMENTS, { filter: 'all', query: 'northstar' });
    expect(searchMatch.count).toBe(1);
    expect(searchMatch.items[0]!.name).toBe('Northstar Labs');

    let animateCalled = false;
    const fakeContainer = {
      children: [{ animate: () => { animateCalled = true; } }],
    } as unknown as HTMLElement;
    expect(playFlipFromRects(fakeContainer, new Map(), { reducedMotion: true })).toBe(0);
    expect(animateCalled).toBe(false);

    const html = renderToStaticMarkup(React.createElement(VeltrixRevenueDashboard));
    for (const euId of VELTRIX_EU_IDS) {
      expect(html, `Missing Veltrix EU binding ${euId}`).toContain(`data-eu-id="${euId}"`);
    }
    expect(html).toMatch(/data-eu-id="eu_L2_vx_hero_mrr"[^>]*data-eu-mutable="LOCKED"/);
    expect(html).toMatch(/data-eu-id="eu_L2_vx_pipeline"[^>]*data-eu-mutable="LOCKED"/);
    expect(html).toContain('id="vx-pipeline-total"');
    expect(html).toContain('id="vx-mix-tooltip"');
  });

  it('validates Talmo dual flagship 14 EU bindings, 2 LOCKED regions, 5-layer cascade CSS, and 57 sessions', () => {
    expect(TALMO_PEOPLE).toHaveLength(6);
    expect(TALMO_INITIAL_SESSIONS).toHaveLength(57);
    expect(TALMO_TOKENS_REQUIRED).toContain('--tm-bg');
    expect(TALMO_TOKENS_REQUIRED).toContain('--tm-accent');

    expect(TALMO_STYLES_CSS).toContain(
      '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
    );
    expect(TALMO_STYLES_CSS).toContain('@layer tokens {');
    expect(TALMO_STYLES_CSS).toContain('@property --tm-accent');
    expect(TALMO_STYLES_CSS).toContain('html[data-palette="studio-sage"]');
    expect(TALMO_STYLES_CSS).toContain('html[data-palette="blueprint-cobalt"]');
    expect(TALMO_STYLES_CSS).toContain('html[data-palette="terracotta-clay"]');
    expect(TALMO_STYLES_CSS).toContain('html[data-palette="graphite-mono"]');
    expect(TALMO_STYLES_CSS).toContain('html[data-theme="dark"]');
    expect(TALMO_STYLES_CSS).toContain('@layer locked-eu-guard {');
    expect(TALMO_STYLES_CSS).toContain('@media (prefers-reduced-motion: reduce)');
    expect(TALMO_STYLES_CSS).toContain('html[data-reduced-motion="true"]');
    expect(TALMO_STYLES_CSS).not.toMatch(/!important/i);

    for (const token of TALMO_TOKENS_REQUIRED) {
      expect(TALMO_STYLES_CSS, `Talmo CSS missing declaration for ${token}`).toContain(`${token}:`);
      expect(TALMO_STYLES_CSS, `Talmo CSS missing var() usage for ${token}`).toContain(`var(${token})`);
    }

    const html = renderToStaticMarkup(React.createElement(TalmoStudioWorkspace));
    for (const euId of TALMO_EU_IDS) {
      expect(html, `Missing Talmo EU binding ${euId}`).toContain(`data-eu-id="${euId}"`);
    }
    expect(html).toMatch(/data-eu-id="eu_L2_tm_kpi_strip"[^>]*data-eu-mutable="LOCKED"/);
    expect(html).toMatch(/data-eu-id="eu_L2_tm_next_up"[^>]*data-eu-mutable="LOCKED"/);
    expect(html).toContain('data-view-choice="studio"');
    expect(html).toContain('data-view-choice="planner"');
    expect(html).toContain('data-view-choice="reports"');
    expect(html).toContain('data-palette-choice="studio-sage"');
  });

  it('validates Edith, Quadrupole 3D+Visual, and Kinetic Loaders 18 dual flagships (5-layer CSS, EU bindings, LOCKED guards)', () => {
    // Edith Swarm Monitor
    expect(EDITH_STYLES_CSS).toContain('@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;');
    expect(EDITH_STYLES_CSS).toContain('@layer locked-eu-guard {');
    expect(EDITH_STYLES_CSS).toContain('html[data-reduced-motion="true"]');
    expect(EDITH_STYLES_CSS).not.toMatch(/!important/i);
    for (const token of EDITH_TOKENS_REQUIRED) {
      expect(EDITH_STYLES_CSS, `Edith CSS missing ${token}`).toContain(`${token}:`);
      expect(EDITH_STYLES_CSS, `Edith CSS missing var(${token})`).toContain(`var(${token})`);
    }
    const edithHtml = renderToStaticMarkup(React.createElement(EdithSwarmMonitor));
    for (const euId of EDITH_EU_IDS) {
      expect(edithHtml, `Missing Edith EU ${euId}`).toContain(`data-eu-id="${euId}"`);
    }
    expect(edithHtml).toMatch(/data-eu-id="eu_L2_ed_primary_stage"[^>]*data-eu-mutable="LOCKED"/);
    expect(edithHtml).toMatch(/data-eu-id="eu_L2_ed_metrics_dock"[^>]*data-eu-mutable="LOCKED"/);
    expect(edithHtml).toContain('data-view-choice="hall"');
    expect(edithHtml).toContain('data-view-choice="trace"');
    expect(edithHtml).toContain('data-view-choice="matrix"');

    // Quadrupole Field Stage
    expect(QUADRUPOLE_STYLES_CSS).toContain('@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;');
    expect(QUADRUPOLE_STYLES_CSS).toContain('@layer locked-eu-guard {');
    expect(QUADRUPOLE_STYLES_CSS).toContain('html[data-reduced-motion="true"]');
    expect(QUADRUPOLE_STYLES_CSS).not.toMatch(/!important/i);
    for (const token of QUADRUPOLE_TOKENS_REQUIRED) {
      expect(QUADRUPOLE_STYLES_CSS, `Quadrupole CSS missing ${token}`).toContain(`${token}:`);
      expect(QUADRUPOLE_STYLES_CSS, `Quadrupole CSS missing var(${token})`).toContain(`var(${token})`);
    }
    const qpHtml = renderToStaticMarkup(React.createElement(QuadrupoleFieldStage));
    for (const euId of QUADRUPOLE_EU_IDS) {
      expect(qpHtml, `Missing Quadrupole EU ${euId}`).toContain(`data-eu-id="${euId}"`);
    }
    expect(qpHtml).toMatch(/data-eu-id="eu_L2_qp_webgl_stage"[^>]*data-eu-mutable="LOCKED"/);
    expect(qpHtml).toMatch(/data-eu-id="eu_L3_qp_proxy_viewport"[^>]*data-eu-mutable="LOCKED"/);
    expect(qpHtml).toContain('data-scroll-chapter="ch-01"');
    expect(qpHtml).toContain('data-scroll-chapter="ch-04"');
    expect(qpHtml).toContain('data-eu-3d-proxy=');
    expect(qpHtml).toContain('data-kaiwu-fallback="true"');

    // Kinetic Loaders 18 Gallery
    expect(KINETIC_LOADERS_GALLERY_STYLES_CSS).toContain(
      '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
    );
    expect(KINETIC_LOADERS_GALLERY_STYLES_CSS).toContain('@layer locked-eu-guard {');
    expect(KINETIC_LOADERS_GALLERY_STYLES_CSS).toContain('html[data-reduced-motion="true"]');
    expect(KINETIC_LOADERS_GALLERY_STYLES_CSS).not.toMatch(/!important/i);
    for (const token of KINETIC_GALLERY_TOKENS_REQUIRED) {
      expect(KINETIC_LOADERS_GALLERY_STYLES_CSS, `Kinetic CSS missing ${token}`).toContain(`${token}:`);
      expect(KINETIC_LOADERS_GALLERY_STYLES_CSS, `Kinetic CSS missing var(${token})`).toContain(`var(${token})`);
    }
    const klHtml = renderToStaticMarkup(React.createElement(KineticLoadersGallery));
    for (const euId of KINETIC_GALLERY_EU_IDS) {
      expect(klHtml, `Missing Kinetic EU ${euId}`).toContain(`data-eu-id="${euId}"`);
    }
    expect(klHtml).toMatch(/data-eu-id="eu_L1_kl_clockbar"[^>]*data-eu-mutable="LOCKED"/);
    expect(klHtml).toMatch(/data-eu-id="eu_L1_kl_catalog"[^>]*data-eu-mutable="LOCKED"/);
    expect(renderToStaticMarkup(React.createElement(KineticLoadersGallery, { layout: 'matrix' }))).toMatch(/data-layout="matrix".*class="kl-card"/s);
    expect(renderToStaticMarkup(React.createElement(KineticLoadersGallery, { layout: 'compare' }))).toMatch(/data-layout="compare".*class="kl-compare-stage"/s);
    expect(renderToStaticMarkup(React.createElement(KineticLoadersGallery, { layout: 'blueprint' }))).toMatch(/data-layout="blueprint".*class="kl-blueprint-row"/s);
  });

  it('validates all 6 harvested flagship primitives and pure engines', () => {
    // 1. ExactGlyphReel (per-digit slot with data-kaiwu-glyph-reel and single text node)
    const reelHtml = renderToStaticMarkup(
      React.createElement(ExactGlyphReel, { value: '$148,400', reducedMotion: true }),
    );
    expect(reelHtml).toContain('data-glyph-value="$148,400"');
    const slotMatches = reelHtml.match(/data-kaiwu-glyph-reel="true"/g) ?? [];
    expect(slotMatches).toHaveLength(6);
    expect(reelHtml).toContain('data-glyph-digit="1"');
    expect(reelHtml).toContain('data-glyph-digit="8"');
    expect(reelHtml).toContain('class="kw-egr-glyph-text">4</span>');

    // 2. SegmentedArcGauge
    const segArcs = computeSegmentedArcs([
      { label: 'A', share: 60 },
      { label: 'B', share: 40 },
    ]);
    expect(segArcs).toHaveLength(2);
    expect(segArcs[0]!.percentageText).toBe('60%');
    const gaugeHtml = renderToStaticMarkup(React.createElement(SegmentedArcGauge));
    expect(gaugeHtml).toContain('$1.28M');

    // 3. RoundedStackedBars
    const barsHtml = renderToStaticMarkup(React.createElement(RoundedStackedBars, { monthCount: 12 }));
    expect(barsHtml).toContain('data-month-count="12"');

    // 4. DependencyGanttBoard + pure Gantt engine (overlap lanes, BFS, cascade shift, undo/redo)
    const tuesday = TALMO_INITIAL_SESSIONS.filter((s) => s.day === 1);
    const overlapping = [
      ...tuesday,
      {
        id: 'overlap-check',
        day: 1,
        person: 'maren',
        start: 11 * 60 + 15,
        duration: 60,
        title: 'Parallel review',
        status: 'booked' as const,
        kind: 'review' as const,
        follows: null,
      },
    ];
    const layout = computeGanttLayout(TALMO_PEOPLE, overlapping);
    const marenRow = layout.rows.find((r) => r.member.id === 'maren');
    expect(marenRow?.laneCount).toBeGreaterThanOrEqual(2);
    expect(layout.curves.length).toBeGreaterThan(0);

    const chain = collectRelatedChain(tuesday, 'mill-handover');
    expect(chain.has('library-review')).toBe(true);
    expect(chain.has('mill-handover')).toBe(true);
    expect(chain.has('structure-markups')).toBe(true);

    const shifted = applyCascadingShift(tuesday, 'library-review', 30);
    expect(shifted.delta).toBe(30);
    expect(shifted.changes.map((c) => c.id)).toEqual([
      'library-review',
      'mill-handover',
      'structure-markups',
    ]);

    let stack = createGanttHistory();
    stack = pushGanttHistory(stack, { label: 'Library massing review', sessions: tuesday });
    const undone = undoGanttHistory(stack, shifted.sessions);
    expect(undone.restored?.sessions).toBe(tuesday);
    const redone = redoGanttHistory(undone.stack, tuesday);
    expect(redone.restored?.sessions).toBe(shifted.sessions);

    const ganttHtml = renderToStaticMarkup(React.createElement(DependencyGanttBoard));
    expect(ganttHtml).toContain('data-eu-id="eu_dependency_gantt_board"');

    // 5. IndustrialKineticLoaders (18 loaders + still mode + 64-frame CSS export)
    expect(KINETIC_LOADER_MODELS).toHaveLength(18);
    const loadersHtml = renderToStaticMarkup(
      React.createElement(IndustrialKineticLoaders, { reducedMotion: true }),
    );
    expect(loadersHtml).toContain('data-loader-mode="still"');
    expect(loadersHtml).toContain('data-loader-count="18"');
    expect(loadersHtml).toContain('data-loader-id="18"');

    const cssKeyframes = exportLoaderCssKeyframes('01', { speed: 1, steps: 64 });
    expect(cssKeyframes).toContain('@keyframes kinetic-loader-01-trace');
    expect(cssKeyframes).toContain('100.0000%');
    expect(cssKeyframes).toContain('@media (prefers-reduced-motion: reduce)');

    const dialKeyframes = exportLoaderCssKeyframes('18', { speed: 1.5, steps: 64 });
    expect(dialKeyframes).toContain('steps(64, end)');

    // 6. SinglePassWebgl2Stage (Stage 0, Stage 1, lowGpu SVG fallback)
    const stage0Html = renderToStaticMarkup(
      React.createElement(SinglePassWebgl2Stage, {
        budgetTier: 'shader_single_pass',
        lowGpu: false,
      }),
    );
    expect(stage0Html).toContain('data-budget-tier="shader_single_pass"');
    expect(stage0Html).toContain('data-eu-3d-proxy=');
    expect(stage0Html).toContain('data-3d-projected-rect=');
    expect(stage0Html).toContain('data-kaiwu-fallback="true"');

    const stage1FallbackHtml = renderToStaticMarkup(
      React.createElement(SinglePassWebgl2Stage, {
        budgetTier: 'instanced_mesh',
        instanceCount: 96,
        lowGpu: true,
      }),
    );
    expect(stage1FallbackHtml).toContain('data-budget-tier="instanced_mesh"');
    expect(stage1FallbackHtml).toContain('data-fallback-active="true"');
    expect(stage1FallbackHtml).toContain('SVG VECTOR STAGE');
  });

  it('exports consistent CSV matching filtered rows in filter-table-panel', () => {
    const csv = buildFilteredCsv([
      { id: 'EU-1', name: 'A', domain: 'uiux', status: 'pass', latencyMs: 12 },
      { id: 'EU-2', name: 'B', domain: '3d', status: 'review', latencyMs: 25 },
    ]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('id,name,domain,status,latency_ms');
    expect(lines[1]).toContain('"EU-1"');
  });
});
