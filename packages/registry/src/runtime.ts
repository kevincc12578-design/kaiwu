import type React from 'react';
import type {
  ComponentCategory,
  ComponentManifest,
  SpatialTier,
} from '@kaiwu/core-contracts';

import { ART_DIRECTION_RECIPES, generateRecipeCss } from './recipes.js';
import { getSharedWebGLManager } from './shared/webgl-singleton.js';

import { commandPaletteManifest } from './components/command-palette/manifest.js';
import { CommandPalette } from './components/command-palette/index.js';
import { dataMetricCardManifest } from './components/data-metric-card/manifest.js';
import { DataMetricCard } from './components/data-metric-card/index.js';
import { filterTablePanelManifest } from './components/filter-table-panel/manifest.js';
import { FilterTablePanel } from './components/filter-table-panel/index.js';
import { kineticMicroPackManifest } from './components/kinetic-micro-pack/manifest.js';
import { KineticMicroPack } from './components/kinetic-micro-pack/index.js';
import { haloGainDialManifest } from './components/halo-gain-dial/manifest.js';
import { HaloGainDial } from './components/halo-gain-dial/index.js';
import { magneticFolderCardManifest } from './components/magnetic-folder-card/manifest.js';
import { MagneticFolderCard } from './components/magnetic-folder-card/index.js';
import { liftingBookmarkDeckManifest } from './components/lifting-bookmark-deck/manifest.js';
import { LiftingBookmarkDeck } from './components/lifting-bookmark-deck/index.js';
import { cylinder3dCarouselManifest } from './components/cylinder-3d-carousel/manifest.js';
import { Cylinder3dCarousel } from './components/cylinder-3d-carousel/index.js';
import { syncedPrismStageManifest } from './components/synced-prism-stage/manifest.js';
import { SyncedPrismStage } from './components/synced-prism-stage/index.js';
import { scrollStoryHeroManifest } from './components/scroll-story-hero/manifest.js';
import { ScrollStoryHero } from './components/scroll-story-hero/index.js';
import { bentoRevealGridManifest } from './components/bento-reveal-grid/manifest.js';
import { BentoRevealGrid } from './components/bento-reveal-grid/index.js';
import { adaptiveWorkbenchShellManifest } from './components/adaptive-workbench-shell/manifest.js';
import { AdaptiveWorkbenchShell } from './components/adaptive-workbench-shell/index.js';
import {
  VELTRIX_TOKENS_REQUIRED,
  veltrixRevenueDashboardManifest,
} from './components/veltrix-revenue-dashboard/manifest.js';
import { VeltrixRevenueDashboard } from './components/veltrix-revenue-dashboard/index.js';
import { VELTRIX_STYLES_CSS } from './components/veltrix-revenue-dashboard/styles.js';

export * from './internal/theme-engine.js';
export * from './internal/layout-engine.js';
export * from './internal/veltrix-metrics.js';

export {
  ART_DIRECTION_RECIPES,
  generateRecipeCss,
  getSharedWebGLManager,
  VELTRIX_TOKENS_REQUIRED,
  VELTRIX_STYLES_CSS,
  veltrixRevenueDashboardManifest,
};

export const REGISTRY_MANIFESTS: ComponentManifest[] = [
  commandPaletteManifest,
  dataMetricCardManifest,
  filterTablePanelManifest,
  kineticMicroPackManifest,
  haloGainDialManifest,
  magneticFolderCardManifest,
  liftingBookmarkDeckManifest,
  cylinder3dCarouselManifest,
  syncedPrismStageManifest,
  scrollStoryHeroManifest,
  bentoRevealGridManifest,
  adaptiveWorkbenchShellManifest,
  veltrixRevenueDashboardManifest,
];

export const COMPONENT_EXPORTS: Record<string, React.ComponentType<any>> = {
  '@kaiwu/command-palette': CommandPalette,
  '@kaiwu/data-metric-card': DataMetricCard,
  '@kaiwu/filter-table-panel': FilterTablePanel,
  '@kaiwu/kinetic-micro-pack': KineticMicroPack,
  '@kaiwu/halo-gain-dial': HaloGainDial,
  '@kaiwu/magnetic-folder-card': MagneticFolderCard,
  '@kaiwu/lifting-bookmark-deck': LiftingBookmarkDeck,
  '@kaiwu/cylinder-3d-carousel': Cylinder3dCarousel,
  '@kaiwu/synced-prism-stage': SyncedPrismStage,
  '@kaiwu/scroll-story-hero': ScrollStoryHero,
  '@kaiwu/bento-reveal-grid': BentoRevealGrid,
  '@kaiwu/adaptive-workbench-shell': AdaptiveWorkbenchShell,
  '@kaiwu/veltrix-revenue-dashboard': VeltrixRevenueDashboard,
};

export function normalizeComponentId(idOrSlug: string): string {
  const trimmed = idOrSlug.trim();
  return trimmed.startsWith('@kaiwu/') ? trimmed : `@kaiwu/${trimmed}`;
}

export function getComponentManifest(idOrSlug: string): ComponentManifest | undefined {
  const id = normalizeComponentId(idOrSlug);
  return REGISTRY_MANIFESTS.find((item) => item.id === id || item.slug === idOrSlug.trim());
}

export function searchRegistry(query: {
  category?: ComponentCategory;
  spatialTier?: SpatialTier;
  q?: string;
}): ComponentManifest[] {
  const q = query.q?.trim().toLowerCase() ?? '';
  return REGISTRY_MANIFESTS.filter((item) => {
    if (query.category && item.category !== query.category) return false;
    if (query.spatialTier && item.spatialTier !== query.spatialTier) return false;
    if (q) {
      const hay = `${item.id} ${item.slug} ${item.name} ${item.description} ${item.category} ${item.defaultEuRole}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export {
  CommandPalette,
  DataMetricCard,
  FilterTablePanel,
  KineticMicroPack,
  HaloGainDial,
  MagneticFolderCard,
  LiftingBookmarkDeck,
  Cylinder3dCarousel,
  SyncedPrismStage,
  ScrollStoryHero,
  BentoRevealGrid,
  AdaptiveWorkbenchShell,
  VeltrixRevenueDashboard,
};
