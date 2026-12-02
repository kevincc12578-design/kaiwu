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
  COMPONENT_EXPORTS,
  REGISTRY_MANIFESTS,
  VELTRIX_COLOR_PROPERTIES,
  VELTRIX_MOVEMENTS,
  VELTRIX_PALETTES,
  VELTRIX_STYLES_CSS,
  VELTRIX_THEME_MODES,
  VELTRIX_TOKENS_REQUIRED,
  VeltrixRevenueDashboard,
  buildVeltrixThemeCss,
  computePipelineArcs,
  computeRevenueMixColumns,
  filterMovements,
  generateRecipeCss,
  getComponentManifest,
  getComponentSourceFiles,
  playFlipFromRects,
  searchRegistry,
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
  it('registers all 13 living components passing ComponentManifestSchema', () => {
    expect(REGISTRY_MANIFESTS).toHaveLength(13);
    const ids = REGISTRY_MANIFESTS.map((m) => m.id);
    expect(new Set(ids).size).toBe(13);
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

  it('renders all 13 components across min/default/max slider extremes with data-eu-id, zero forbidden microcopy, and zero external links', () => {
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
  });

  it('supports searchRegistry filtering and exports complete source files including shared webgl singleton and internal engines', async () => {
    expect(searchRegistry({ category: 'tactile-3d' })).toHaveLength(5);
    expect(searchRegistry({ spatialTier: 'DOM_SYNCED_3D' }).map((m) => m.id)).toEqual([
      '@kaiwu/synced-prism-stage',
    ]);
    expect(searchRegistry({ q: 'halo' }).map((m) => m.id)).toEqual(['@kaiwu/halo-gain-dial']);
    expect(searchRegistry({ q: 'veltrix' }).map((m) => m.id)).toEqual([
      '@kaiwu/veltrix-revenue-dashboard',
    ]);

    const prismFiles = await getComponentSourceFiles('@kaiwu/synced-prism-stage');
    const prismPaths = prismFiles.map((f) => f.path);
    expect(prismPaths).toContain('components/synced-prism-stage/index.tsx');
    expect(prismPaths).toContain('components/synced-prism-stage/manifest.ts');
    expect(prismPaths).toContain('shared/hooks.ts');
    expect(prismPaths).toContain('shared/webgl-singleton.ts');

    const veltrixFiles = await getComponentSourceFiles('@kaiwu/veltrix-revenue-dashboard');
    const veltrixPaths = veltrixFiles.map((f) => f.path);
    expect(veltrixPaths).toContain('components/veltrix-revenue-dashboard/index.tsx');
    expect(veltrixPaths).toContain('components/veltrix-revenue-dashboard/manifest.ts');
    expect(veltrixPaths).toContain('components/veltrix-revenue-dashboard/styles.ts');
    expect(veltrixPaths).toContain('components/veltrix-revenue-dashboard/VeltrixCharts.tsx');
    expect(veltrixPaths).toContain('components/veltrix-revenue-dashboard/VeltrixCustomizeDialog.tsx');
    expect(veltrixPaths).toContain('internal/theme-engine.ts');
    expect(veltrixPaths).toContain('internal/layout-engine.ts');
    expect(veltrixPaths).toContain('internal/veltrix-metrics.ts');
    expect(veltrixPaths).toContain('shared/hooks.ts');

    for (const f of [...prismFiles, ...veltrixFiles]) {
      for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
        expect(f.content).not.toContain(phrase);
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

    // playFlipFromRects must skip without touching DOM when reducedMotion is true.
    let animateCalled = false;
    const fakeContainer = {
      children: [{ animate: () => { animateCalled = true; } }],
    } as unknown as HTMLElement;
    playFlipFromRects(fakeContainer, new Map(), { reducedMotion: true });
    expect(animateCalled).toBe(false);

    const html = renderToStaticMarkup(React.createElement(VeltrixRevenueDashboard));
    for (const euId of VELTRIX_EU_IDS) {
      expect(html, `Missing Veltrix EU binding ${euId}`).toContain(`data-eu-id="${euId}"`);
    }
    expect(html).toMatch(/data-eu-id="eu_L2_vx_hero_mrr"[^>]*data-eu-mutable="LOCKED"/);
    expect(html).toMatch(/data-eu-id="eu_L2_vx_pipeline"[^>]*data-eu-mutable="LOCKED"/);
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
