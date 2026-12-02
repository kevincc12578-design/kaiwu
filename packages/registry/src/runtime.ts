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

import { exactGlyphReelManifest } from './components/exact-glyph-reel/manifest.js';
import { ExactGlyphReel } from './components/exact-glyph-reel/index.js';
import { segmentedArcGaugeManifest } from './components/segmented-arc-gauge/manifest.js';
import { SegmentedArcGauge, computeSegmentedArcs } from './components/segmented-arc-gauge/index.js';
import { roundedStackedBarsManifest } from './components/rounded-stacked-bars/manifest.js';
import { RoundedStackedBars } from './components/rounded-stacked-bars/index.js';
import { dependencyGanttBoardManifest } from './components/dependency-gantt-board/manifest.js';
import { DependencyGanttBoard } from './components/dependency-gantt-board/index.js';
import { industrialKineticLoadersManifest } from './components/industrial-kinetic-loaders/manifest.js';
import {
  IndustrialKineticLoaders,
  KINETIC_LOADER_MODELS,
  exportLoaderCssKeyframes,
} from './components/industrial-kinetic-loaders/index.js';
import { singlePassWebgl2StageManifest } from './components/single-pass-webgl2-stage/manifest.js';
import { SinglePassWebgl2Stage } from './components/single-pass-webgl2-stage/index.js';
import {
  TALMO_TOKENS_REQUIRED,
  talmoStudioWorkspaceManifest,
} from './components/talmo-studio-workspace/manifest.js';
import { TalmoStudioWorkspace } from './components/talmo-studio-workspace/index.js';
import { TALMO_STYLES_CSS } from './components/talmo-studio-workspace/styles.js';
import {
  EDITH_TOKENS_REQUIRED,
  edithSwarmMonitorManifest,
} from './components/edith-swarm-monitor/manifest.js';
import { EdithSwarmMonitor } from './components/edith-swarm-monitor/index.js';
import { EDITH_STYLES_CSS } from './components/edith-swarm-monitor/styles.js';
import {
  QUADRUPOLE_TOKENS_REQUIRED,
  quadrupoleFieldStageManifest,
} from './components/quadrupole-field-stage/manifest.js';
import { QuadrupoleFieldStage } from './components/quadrupole-field-stage/index.js';
import { QUADRUPOLE_STYLES_CSS } from './components/quadrupole-field-stage/styles.js';
import {
  KINETIC_GALLERY_TOKENS_REQUIRED,
  kineticLoadersGalleryManifest,
} from './components/kinetic-loaders-gallery/manifest.js';
import { KineticLoadersGallery } from './components/kinetic-loaders-gallery/index.js';
import { KINETIC_LOADERS_GALLERY_STYLES_CSS } from './components/kinetic-loaders-gallery/styles.js';
import { refractiveGlassDockManifest } from './components/refractive-glass-dock/manifest.js';
import {
  RefractiveGlassDock,
  useGlassSheen,
  SlidingSegmentedControl,
  OrbitProgressArc,
} from './components/refractive-glass-dock/index.js';
import { REFRACTIVE_GLASS_DOCK_CSS } from './components/refractive-glass-dock/styles.js';
import {
  CODE_XR_TOKENS_REQUIRED,
  codeXrWorkspaceManifest,
} from './components/code-xr-workspace/manifest.js';
import { CodeXrWorkspace } from './components/code-xr-workspace/index.js';
import { CODE_XR_STYLES_CSS } from './components/code-xr-workspace/styles.js';
import {
  HAVEN_TOKENS_REQUIRED,
  havenAdminWorkspaceManifest,
} from './components/haven-admin-workspace/manifest.js';
import { HavenAdminWorkspace } from './components/haven-admin-workspace/index.js';
import { HAVEN_STYLES_CSS } from './components/haven-admin-workspace/styles.js';
import {
  REFRACT_TOKENS_REQUIRED,
  refractCrmWorkspaceManifest,
} from './components/refract-crm-workspace/manifest.js';
import { RefractCrmWorkspace } from './components/refract-crm-workspace/index.js';
import { REFRACT_STYLES_CSS } from './components/refract-crm-workspace/styles.js';

export * from './internal/theme-engine.js';
export * from './internal/layout-engine.js';
export * from './internal/veltrix-metrics.js';
export * from './components/dependency-gantt-board/gantt-engine.js';
export * from './components/talmo-studio-workspace/talmo-theme.js';
export * from './components/talmo-studio-workspace/talmo-data.js';
export * from './components/edith-swarm-monitor/edith-theme.js';
export * from './components/edith-swarm-monitor/edith-data.js';
export * from './components/quadrupole-field-stage/quadrupole-theme.js';
export * from './components/quadrupole-field-stage/quadrupole-data.js';
export * from './components/kinetic-loaders-gallery/kinetic-theme.js';
export * from './components/kinetic-loaders-gallery/kinetic-specs.js';
export * from './components/code-xr-workspace/code-xr-theme.js';
export * from './components/code-xr-workspace/code-xr-data.js';
export * from './components/haven-admin-workspace/haven-theme.js';
export * from './components/haven-admin-workspace/haven-data.js';
export * from './components/refract-crm-workspace/refract-theme.js';
export * from './components/refract-crm-workspace/refract-data.js';

export interface ShellStyleBundle {
  readonly componentId: string;
  readonly styleId: string;
  readonly styleFilename: string;
  readonly css: string;
  readonly layered: boolean;
  readonly htmlLang: string;
  readonly htmlAttrMap: Readonly<Record<string, string>>;
  readonly defaultHtmlAttrs: Readonly<Record<string, string>>;
}

export {
  ART_DIRECTION_RECIPES,
  generateRecipeCss,
  getSharedWebGLManager,
  VELTRIX_TOKENS_REQUIRED,
  VELTRIX_STYLES_CSS,
  veltrixRevenueDashboardManifest,
  TALMO_TOKENS_REQUIRED,
  TALMO_STYLES_CSS,
  talmoStudioWorkspaceManifest,
  EDITH_TOKENS_REQUIRED,
  EDITH_STYLES_CSS,
  edithSwarmMonitorManifest,
  QUADRUPOLE_TOKENS_REQUIRED,
  QUADRUPOLE_STYLES_CSS,
  quadrupoleFieldStageManifest,
  KINETIC_GALLERY_TOKENS_REQUIRED,
  KINETIC_LOADERS_GALLERY_STYLES_CSS,
  kineticLoadersGalleryManifest,
  REFRACTIVE_GLASS_DOCK_CSS,
  refractiveGlassDockManifest,
  useGlassSheen,
  SlidingSegmentedControl,
  OrbitProgressArc,
  CODE_XR_TOKENS_REQUIRED,
  CODE_XR_STYLES_CSS,
  codeXrWorkspaceManifest,
  HAVEN_TOKENS_REQUIRED,
  HAVEN_STYLES_CSS,
  havenAdminWorkspaceManifest,
  REFRACT_TOKENS_REQUIRED,
  REFRACT_STYLES_CSS,
  refractCrmWorkspaceManifest,
  computeSegmentedArcs,
  KINETIC_LOADER_MODELS,
  exportLoaderCssKeyframes,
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
  exactGlyphReelManifest,
  segmentedArcGaugeManifest,
  roundedStackedBarsManifest,
  dependencyGanttBoardManifest,
  industrialKineticLoadersManifest,
  singlePassWebgl2StageManifest,
  talmoStudioWorkspaceManifest,
  edithSwarmMonitorManifest,
  quadrupoleFieldStageManifest,
  kineticLoadersGalleryManifest,
  refractiveGlassDockManifest,
  codeXrWorkspaceManifest,
  havenAdminWorkspaceManifest,
  refractCrmWorkspaceManifest,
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
  '@kaiwu/exact-glyph-reel': ExactGlyphReel,
  '@kaiwu/segmented-arc-gauge': SegmentedArcGauge,
  '@kaiwu/rounded-stacked-bars': RoundedStackedBars,
  '@kaiwu/dependency-gantt-board': DependencyGanttBoard,
  '@kaiwu/industrial-kinetic-loaders': IndustrialKineticLoaders,
  '@kaiwu/single-pass-webgl2-stage': SinglePassWebgl2Stage,
  '@kaiwu/talmo-studio-workspace': TalmoStudioWorkspace,
  '@kaiwu/edith-swarm-monitor': EdithSwarmMonitor,
  '@kaiwu/quadrupole-field-stage': QuadrupoleFieldStage,
  '@kaiwu/kinetic-loaders-gallery': KineticLoadersGallery,
  '@kaiwu/refractive-glass-dock': RefractiveGlassDock,
  '@kaiwu/code-xr-workspace': CodeXrWorkspace,
  '@kaiwu/haven-admin-workspace': HavenAdminWorkspace,
  '@kaiwu/refract-crm-workspace': RefractCrmWorkspace,
};

export const SHELL_STYLE_BUNDLES: Readonly<Record<string, string>> = {
  '@kaiwu/veltrix-revenue-dashboard': VELTRIX_STYLES_CSS,
  '@kaiwu/talmo-studio-workspace': TALMO_STYLES_CSS,
  '@kaiwu/edith-swarm-monitor': EDITH_STYLES_CSS,
  '@kaiwu/quadrupole-field-stage': QUADRUPOLE_STYLES_CSS,
  '@kaiwu/kinetic-loaders-gallery': KINETIC_LOADERS_GALLERY_STYLES_CSS,
  '@kaiwu/code-xr-workspace': CODE_XR_STYLES_CSS,
  '@kaiwu/haven-admin-workspace': HAVEN_STYLES_CSS,
  '@kaiwu/refract-crm-workspace': REFRACT_STYLES_CSS,
};

export const SELF_CONTAINED_SHELL_IDS: ReadonlySet<string> = new Set(
  REGISTRY_MANIFESTS.filter((manifest) => manifest.shellMeta?.selfContained).map(
    (manifest) => manifest.id,
  ),
);

export function normalizeComponentId(idOrSlug: string): string {
  const trimmed = idOrSlug.trim();
  return trimmed.startsWith('@kaiwu/') ? trimmed : `@kaiwu/${trimmed}`;
}

export function getComponentManifest(idOrSlug: string): ComponentManifest | undefined {
  const id = normalizeComponentId(idOrSlug);
  return REGISTRY_MANIFESTS.find((item) => item.id === id || item.slug === idOrSlug.trim());
}

export function getShellStyleBundle(idOrSlug: string): ShellStyleBundle | undefined {
  const manifest = getComponentManifest(idOrSlug);
  if (!manifest?.shellMeta) return undefined;
  const css = SHELL_STYLE_BUNDLES[manifest.id];
  if (typeof css !== 'string') return undefined;
  return {
    componentId: manifest.id,
    styleId: manifest.shellMeta.styleId,
    styleFilename: manifest.shellMeta.styleFilename,
    css,
    layered: manifest.shellMeta.layered,
    htmlLang: manifest.shellMeta.htmlLang,
    htmlAttrMap: manifest.shellMeta.htmlAttrMap,
    defaultHtmlAttrs: manifest.shellMeta.defaultHtmlAttrs,
  };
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
  ExactGlyphReel,
  SegmentedArcGauge,
  RoundedStackedBars,
  DependencyGanttBoard,
  IndustrialKineticLoaders,
  SinglePassWebgl2Stage,
  TalmoStudioWorkspace,
  EdithSwarmMonitor,
  QuadrupoleFieldStage,
  KineticLoadersGallery,
  RefractiveGlassDock,
  CodeXrWorkspace,
  HavenAdminWorkspace,
  RefractCrmWorkspace,
};
