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
  generateRecipeCss,
  getComponentManifest,
  getComponentSourceFiles,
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
  it('registers all 12 living components passing ComponentManifestSchema', () => {
    expect(REGISTRY_MANIFESTS).toHaveLength(12);
    const ids = REGISTRY_MANIFESTS.map((m) => m.id);
    expect(new Set(ids).size).toBe(12);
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

    // Verify SPEC_00 section 5 exact hex constants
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

  it('renders all 12 components across min/default/max slider extremes with data-eu-id, zero forbidden microcopy, and zero external links', () => {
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

  it('supports searchRegistry filtering and exports complete source files including shared webgl singleton', async () => {
    expect(searchRegistry({ category: 'tactile-3d' })).toHaveLength(5);
    expect(searchRegistry({ spatialTier: 'DOM_SYNCED_3D' }).map((m) => m.id)).toEqual([
      '@kaiwu/synced-prism-stage',
    ]);
    expect(searchRegistry({ q: 'halo' }).map((m) => m.id)).toEqual(['@kaiwu/halo-gain-dial']);

    const prismFiles = await getComponentSourceFiles('@kaiwu/synced-prism-stage');
    const paths = prismFiles.map((f) => f.path);
    expect(paths).toContain('components/synced-prism-stage/index.tsx');
    expect(paths).toContain('components/synced-prism-stage/manifest.ts');
    expect(paths).toContain('shared/hooks.ts');
    expect(paths).toContain('shared/webgl-singleton.ts');

    for (const f of prismFiles) {
      for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
        expect(f.content).not.toContain(phrase);
      }
    }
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
