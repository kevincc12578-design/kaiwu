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
import { AURORA_TOKENS_REQUIRED, definedAuroraStageManifest } from './components/defined-aurora-stage/manifest.js';
import { DefinedAuroraStage } from './components/defined-aurora-stage/index.js';
import { AURORA_STYLES_CSS } from './components/defined-aurora-stage/styles.js';
import { ATELIER_TOKENS_REQUIRED, atelierOsWorkspaceManifest } from './components/atelier-os-workspace/manifest.js';
import { AtelierOsWorkspace } from './components/atelier-os-workspace/index.js';
import { ATELIER_STYLES_CSS } from './components/atelier-os-workspace/styles.js';
import { KINETIX_TOKENS_REQUIRED, kinetixComputeStudioManifest } from './components/kinetix-compute-studio/manifest.js';
import { KinetixComputeStudio } from './components/kinetix-compute-studio/index.js';
import { KINETIX_STYLES_CSS } from './components/kinetix-compute-studio/styles.js';
import { AETHER_TOKENS_REQUIRED, aetherSpatialEditorialManifest } from './components/aether-spatial-editorial/manifest.js';
import { AetherSpatialEditorial } from './components/aether-spatial-editorial/index.js';
import { AETHER_STYLES_CSS } from './components/aether-spatial-editorial/styles.js';
import { SCROLLTIDE_TOKENS_REQUIRED, scrolltideTactileStudioManifest } from './components/scrolltide-tactile-studio/manifest.js';
import { ScrolltideTactileStudio } from './components/scrolltide-tactile-studio/index.js';
import { SCROLLTIDE_STYLES_CSS } from './components/scrolltide-tactile-studio/styles.js';
import { UI_MOMENTS_TOKENS_REQUIRED, uiMomentsMatrixManifest } from './components/ui-moments-matrix/manifest.js';
import { UiMomentsMatrix } from './components/ui-moments-matrix/index.js';
import { UI_MOMENTS_STYLES_CSS } from './components/ui-moments-matrix/styles.js';
import { LINEAR_TOKENS_REQUIRED, linearIssueWorkspaceManifest } from './components/linear-issue-workspace/manifest.js';
import { LinearIssueWorkspace } from './components/linear-issue-workspace/index.js';
import { LINEAR_STYLES_CSS } from './components/linear-issue-workspace/styles.js';
import { SCREEN_STUDIO_TOKENS_REQUIRED, screenStudioEditorManifest } from './components/screen-studio-editor/manifest.js';
import { ScreenStudioEditor } from './components/screen-studio-editor/index.js';
import { SCREEN_STUDIO_STYLES_CSS } from './components/screen-studio-editor/styles.js';
import { FAMILY_TOKENS_REQUIRED, familyWalletWorkspaceManifest } from './components/family-wallet-workspace/manifest.js';
import { FamilyWalletWorkspace } from './components/family-wallet-workspace/index.js';
import { FAMILY_STYLES_CSS } from './components/family-wallet-workspace/styles.js';
import { POOLSUITE_TOKENS_REQUIRED, poolsuiteRetroDesktopManifest } from './components/poolsuite-retro-desktop/manifest.js';
import { PoolsuiteRetroDesktop } from './components/poolsuite-retro-desktop/index.js';
import { POOLSUITE_STYLES_CSS } from './components/poolsuite-retro-desktop/styles.js';
import { AXIOM_TOKENS_REQUIRED, axiomTelemetryHudManifest } from './components/axiom-telemetry-hud/manifest.js';
import { AxiomTelemetryHud } from './components/axiom-telemetry-hud/index.js';
import { AXIOM_STYLES_CSS } from './components/axiom-telemetry-hud/styles.js';
import { RESEND_TOKENS_REQUIRED, resendDevConsoleManifest } from './components/resend-dev-console/manifest.js';
import { ResendDevConsole } from './components/resend-dev-console/index.js';
import { RESEND_STYLES_CSS } from './components/resend-dev-console/styles.js';
import { RAYCAST_TOKENS_REQUIRED, raycastCommandHudManifest } from './components/raycast-command-hud/manifest.js';
import { RaycastCommandHud } from './components/raycast-command-hud/index.js';
import { RAYCAST_STYLES_CSS } from './components/raycast-command-hud/styles.js';
import { NOTHING_TOKENS_REQUIRED, nothingDotHudManifest } from './components/nothing-dot-hud/manifest.js';
import { NothingDotHud } from './components/nothing-dot-hud/index.js';
import { NOTHING_STYLES_CSS } from './components/nothing-dot-hud/styles.js';
import { RAUNO_TOKENS_REQUIRED, raunoCraftLabManifest } from './components/rauno-craft-lab/manifest.js';
import { RaunoCraftLab } from './components/rauno-craft-lab/index.js';
import { RAUNO_STYLES_CSS } from './components/rauno-craft-lab/styles.js';
import { AMIE_TOKENS_REQUIRED, amieCollabWorkspaceManifest } from './components/amie-collab-workspace/manifest.js';
import { AmieCollabWorkspace } from './components/amie-collab-workspace/index.js';
import { AMIE_STYLES_CSS } from './components/amie-collab-workspace/styles.js';
import { WEEKSYNC_TOKENS_REQUIRED, weeksyncPaperWorkspaceManifest } from './components/weeksync-paper-workspace/manifest.js';
import { WeeksyncPaperWorkspace } from './components/weeksync-paper-workspace/index.js';
import { WEEKSYNC_STYLES_CSS } from './components/weeksync-paper-workspace/styles.js';
import { DAYLIGHT_TOKENS_REQUIRED, daylightEinkWorkspaceManifest } from './components/daylight-eink-workspace/manifest.js';
import { DaylightEinkWorkspace } from './components/daylight-eink-workspace/index.js';
import { DAYLIGHT_STYLES_CSS } from './components/daylight-eink-workspace/styles.js';
import { KNOB_TOKENS_REQUIRED, knobHardwareShowcaseManifest } from './components/knob-hardware-showcase/manifest.js';
import { KnobHardwareShowcase } from './components/knob-hardware-showcase/index.js';
import { KNOB_STYLES_CSS } from './components/knob-hardware-showcase/styles.js';
import { NOGOOD_TOKENS_REQUIRED, nogoodBrutalSiteManifest } from './components/nogood-brutal-site/manifest.js';
import { NogoodBrutalSite } from './components/nogood-brutal-site/index.js';
import { NOGOOD_STYLES_CSS } from './components/nogood-brutal-site/styles.js';
import { FLUXBEAM_TOKENS_REQUIRED, fluxbeamKinetixWorkspaceManifest } from './components/fluxbeam-kinetix-workspace/manifest.js';
import { FluxbeamKinetixWorkspace } from './components/fluxbeam-kinetix-workspace/index.js';
import { FLUXBEAM_STYLES_CSS } from './components/fluxbeam-kinetix-workspace/styles.js';
import { DATA_CHARTS_TOKENS_REQUIRED, dataChartsGalleryManifest } from './components/data-charts-gallery/manifest.js';
import { DataChartsGallery } from './components/data-charts-gallery/index.js';
import { DATA_CHARTS_STYLES_CSS } from './components/data-charts-gallery/styles.js';
import { LIVE_ACTIVITIES_TOKENS_REQUIRED, liveActivitiesWallManifest } from './components/live-activities-wall/manifest.js';
import { LiveActivitiesWall } from './components/live-activities-wall/index.js';
import { LIVE_ACTIVITIES_STYLES_CSS } from './components/live-activities-wall/styles.js';
import { morphActionButtonManifest } from './components/morph-action-button/manifest.js';
import { MorphActionButton } from './components/morph-action-button/index.js';
import { blurTextMorphManifest } from './components/blur-text-morph/manifest.js';
import { BlurTextMorph } from './components/blur-text-morph/index.js';
import { onboardingChecklistManifest } from './components/onboarding-checklist/manifest.js';
import { OnboardingChecklist } from './components/onboarding-checklist/index.js';
import { otpMorphInputManifest } from './components/otp-morph-input/manifest.js';
import { OtpMorphInput } from './components/otp-morph-input/index.js';
import { sdkCodeSwitcherManifest } from './components/sdk-code-switcher/manifest.js';
import { SdkCodeSwitcher } from './components/sdk-code-switcher/index.js';
import { inlineStackConfirmManifest } from './components/inline-stack-confirm/manifest.js';
import { InlineStackConfirm } from './components/inline-stack-confirm/index.js';
import { commuteRouteSwitcherManifest } from './components/commute-route-switcher/manifest.js';
import { CommuteRouteSwitcher } from './components/commute-route-switcher/index.js';
import { holographicCheckoutCardManifest } from './components/holographic-checkout-card/manifest.js';
import { HolographicCheckoutCard } from './components/holographic-checkout-card/index.js';
import { coverDropImporterManifest } from './components/cover-drop-importer/manifest.js';
import { CoverDropImporter } from './components/cover-drop-importer/index.js';
import { weatherCurveScrubberManifest } from './components/weather-curve-scrubber/manifest.js';
import { WeatherCurveScrubber } from './components/weather-curve-scrubber/index.js';
import { fluidAccordionManifest } from './components/fluid-accordion/manifest.js';
import { FluidAccordion } from './components/fluid-accordion/index.js';
import { subscriptionPausePickerManifest } from './components/subscription-pause-picker/manifest.js';
import { SubscriptionPausePicker } from './components/subscription-pause-picker/index.js';
import { tabGroupBarManifest } from './components/tab-group-bar/manifest.js';
import { TabGroupBar } from './components/tab-group-bar/index.js';
import { breadcrumbFileExplorerManifest } from './components/breadcrumb-file-explorer/manifest.js';
import { BreadcrumbFileExplorer } from './components/breadcrumb-file-explorer/index.js';
import { aiStreamCitationsManifest } from './components/ai-stream-citations/manifest.js';
import { AiStreamCitations } from './components/ai-stream-citations/index.js';
import { secretKeyMaskRowManifest } from './components/secret-key-mask-row/manifest.js';
import { SecretKeyMaskRow } from './components/secret-key-mask-row/index.js';
import { frostedFolderArchiveManifest } from './components/frosted-folder-archive/manifest.js';
import { FrostedFolderArchive } from './components/frosted-folder-archive/index.js';
import { inlineRewriteDraftManifest } from './components/inline-rewrite-draft/manifest.js';
import { InlineRewriteDraft } from './components/inline-rewrite-draft/index.js';
import { WORK_COMPONENT_MANIFESTS } from './work-components.js';
import { MoRevenueTrend } from './components/mo-revenue-trend/index.js';
import { MoMetricGrid } from './components/mo-metric-grid/index.js';
import { MoAgenda } from './components/mo-agenda/index.js';
import { MoTargetBars } from './components/mo-target-bars/index.js';
import { MoPipeline } from './components/mo-pipeline/index.js';
import { MoSellerRanking } from './components/mo-seller-ranking/index.js';
import { MoDealEditor } from './components/mo-deal-editor/index.js';
import { SculptCardStack } from './components/sculpt-card-stack/index.js';
import { SculptScoreDial } from './components/sculpt-score-dial/index.js';
import { SculptFactorGrid } from './components/sculpt-factor-grid/index.js';
import { SculptScoreGrowth } from './components/sculpt-score-growth/index.js';
import { SculptBalance } from './components/sculpt-balance/index.js';
import { SculptOffers } from './components/sculpt-offers/index.js';
import { SculptUtilization } from './components/sculpt-utilization/index.js';
import { StudioGlassNav } from './components/studio-glass-nav/index.js';
import { StudioSpaceSwitcher } from './components/studio-space-switcher/index.js';
import { StudioCommandSearch } from './components/studio-command-search/index.js';
import { StudioProjectGrid } from './components/studio-project-grid/index.js';
import { StudioActivityFeed } from './components/studio-activity-feed/index.js';
import { StudioMetricStrip } from './components/studio-metric-strip/index.js';

export type { RevenuePoint, MoRevenueTrendProps } from './components/mo-revenue-trend/index.js';
export type { SalesMetric, MoMetricGridProps } from './components/mo-metric-grid/index.js';
export type { AgendaEvent, MoAgendaProps } from './components/mo-agenda/index.js';
export type { TargetPeriod, MoTargetBarsProps } from './components/mo-target-bars/index.js';
export type { PipelineStage, MoPipelineProps } from './components/mo-pipeline/index.js';
export type { SellerStats, MoSellerRankingProps } from './components/mo-seller-ranking/index.js';
export type { DealDraft, MoDealEditorProps } from './components/mo-deal-editor/index.js';
export type { WalletCard, SculptCardStackProps } from './components/sculpt-card-stack/index.js';
export type { SculptScoreDialProps } from './components/sculpt-score-dial/index.js';
export type { CreditFactor, SculptFactorGridProps } from './components/sculpt-factor-grid/index.js';
export type { ScoreObservation, SculptScoreGrowthProps } from './components/sculpt-score-growth/index.js';
export type { SculptBalanceProps } from './components/sculpt-balance/index.js';
export type { CreditOffer, SculptOffersProps } from './components/sculpt-offers/index.js';
export type { SculptUtilizationProps } from './components/sculpt-utilization/index.js';
export type { StudioDestination, StudioGlassNavProps } from './components/studio-glass-nav/index.js';
export type { WorkspaceChoice, StudioSpaceSwitcherProps } from './components/studio-space-switcher/index.js';
export type { StudioSearchItem, StudioCommandSearchProps } from './components/studio-command-search/index.js';
export type { StudioProject, StudioProjectGridProps } from './components/studio-project-grid/index.js';
export type { WorkspaceEvent, StudioActivityFeedProps } from './components/studio-activity-feed/index.js';
export type { StudioMeasure, StudioMetricStripProps } from './components/studio-metric-strip/index.js';
export type { WorkProps } from './shared/WorkSurface.js';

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
export * from './components/defined-aurora-stage/aurora-theme.js';
export * from './components/defined-aurora-stage/aurora-data.js';
export * from './components/atelier-os-workspace/atelier-theme.js';
export * from './components/atelier-os-workspace/atelier-data.js';
export * from './components/kinetix-compute-studio/kinetix-theme.js';
export * from './components/kinetix-compute-studio/kinetix-data.js';
export * from './components/aether-spatial-editorial/aether-theme.js';
export * from './components/aether-spatial-editorial/aether-data.js';
export * from './components/scrolltide-tactile-studio/scrolltide-theme.js';
export * from './components/scrolltide-tactile-studio/scrolltide-data.js';
export * from './components/ui-moments-matrix/ui-moments-theme.js';
export * from './components/ui-moments-matrix/ui-moments-data.js';
export * from './components/linear-issue-workspace/linear-theme.js';
export * from './components/linear-issue-workspace/linear-data.js';
export * from './components/screen-studio-editor/screen-studio-theme.js';
export * from './components/screen-studio-editor/screen-studio-data.js';
export * from './components/family-wallet-workspace/family-theme.js';
export * from './components/family-wallet-workspace/family-data.js';
export * from './components/poolsuite-retro-desktop/poolsuite-theme.js';
export * from './components/poolsuite-retro-desktop/poolsuite-data.js';
export * from './components/axiom-telemetry-hud/axiom-theme.js';
export * from './components/axiom-telemetry-hud/axiom-data.js';
export * from './components/resend-dev-console/resend-theme.js';
export * from './components/resend-dev-console/resend-data.js';
export * from './components/raycast-command-hud/raycast-theme.js';
export * from './components/raycast-command-hud/raycast-data.js';
export * from './components/nothing-dot-hud/nothing-theme.js';
export * from './components/nothing-dot-hud/nothing-data.js';
export * from './components/rauno-craft-lab/rauno-theme.js';
export * from './components/rauno-craft-lab/rauno-data.js';
export * from './components/amie-collab-workspace/amie-theme.js';
export * from './components/amie-collab-workspace/amie-data.js';
export * from './components/weeksync-paper-workspace/weeksync-theme.js';
export * from './components/weeksync-paper-workspace/weeksync-data.js';
export * from './components/daylight-eink-workspace/daylight-theme.js';
export * from './components/daylight-eink-workspace/daylight-data.js';
export * from './components/knob-hardware-showcase/knob-theme.js';
export * from './components/knob-hardware-showcase/knob-data.js';
export * from './components/nogood-brutal-site/nogood-theme.js';
export * from './components/nogood-brutal-site/nogood-data.js';
export * from './components/fluxbeam-kinetix-workspace/fluxbeam-theme.js';
export * from './components/fluxbeam-kinetix-workspace/fluxbeam-data.js';
export {
  DATA_CHARTS_THEME_CSS, DATA_CHARTS_TOKENS,
  LAYOUTS as DATA_CHARTS_LAYOUTS, PALETTES as DATA_CHARTS_PALETTES, PALETTE_IDS as DATA_CHARTS_PALETTE_IDS,
  isLayout as isDataChartsLayout, isPalette as isDataChartsPalette,
  type Layout as DataChartsLayout, type Palette as DataChartsPalette,
} from './components/data-charts-gallery/data-charts-theme.js';
export {
  NARRATIVE as DATA_CHARTS_NARRATIVE, HOURS as DATA_CHARTS_HOURS, TOTAL as DATA_CHARTS_TOTAL, PEAK as DATA_CHARTS_PEAK,
  thousands as formatDataChartsThousands, CONTOUR_VERTICES, AUTO_INTERVAL_MS,
  FAMILIES as DATA_CHARTS_FAMILIES, FAMILY_IDS as DATA_CHARTS_FAMILY_IDS, FILTERS as DATA_CHARTS_FILTERS,
  CHARTS as DATA_CHARTS_LIST, chartSpec,
  type Family as DataChartsFamily, type Category as DataChartsCategory, type Chart as DataChartsItem, type ChartKey,
} from './components/data-charts-gallery/data-charts-data.js';
export {
  LIVE_ACTIVITIES_THEME_CSS, LIVE_ACTIVITIES_TOKENS,
  LAYOUTS as LIVE_ACTIVITIES_LAYOUTS, PALETTES as LIVE_ACTIVITIES_PALETTES, PALETTE_IDS as LIVE_ACTIVITIES_PALETTE_IDS,
  isLayout as isLiveActivitiesLayout, isPalette as isLiveActivitiesPalette,
  type Layout as LiveActivitiesLayout, type Palette as LiveActivitiesPalette,
} from './components/live-activities-wall/live-activities-theme.js';
export {
  NARRATIVE as LIVE_ACTIVITIES_NARRATIVE, FAMILIES as LIVE_ACTIVITIES_FAMILIES, FAMILY_IDS as LIVE_ACTIVITIES_FAMILY_IDS,
  FILTERS as LIVE_ACTIVITIES_FILTERS, ACTIVITIES as LIVE_ACTIVITIES_LIST, TRACKS as LIVE_ACTIVITIES_TRACKS,
  ORDER as LIVE_ACTIVITIES_ORDER, STOPS as LIVE_ACTIVITIES_STOPS, CADENCE as LIVE_ACTIVITIES_CADENCE,
  RAIN as LIVE_ACTIVITIES_RAIN, INITIAL as LIVE_ACTIVITIES_INITIAL, mmss as formatLiveActivityMmss,
  changeTrack as changeLiveActivityTrack, advance as advanceLiveActivityTelemetry,
  flightFraction, rideFraction, readings as liveActivityReadings, pills as liveActivityPills, snapshot as liveActivitySnapshot,
  type Family as LiveActivitiesFamily, type Category as LiveActivitiesCategory, type Activity as LiveActivityItem,
  type Telemetry as LiveActivitiesTelemetry,
} from './components/live-activities-wall/live-activities-data.js';
// Disambiguate shared helper exports across self-contained shell themes and data modules.
export type { Route } from './components/kinetix-compute-studio/kinetix-data.js';
export { PALETTE_IDS, LAYOUT_IDS, PALETTES, isPalette, isLayout } from './components/kinetix-compute-studio/kinetix-theme.js';
export {
  PALETTE_IDS as UI_MOMENTS_PALETTE_IDS, LAYOUT_IDS as UI_MOMENTS_LAYOUT_IDS, PALETTES as UI_MOMENTS_PALETTES,
  isPalette as isUiMomentsPalette, isLayout as isUiMomentsLayout,
} from './components/ui-moments-matrix/ui-moments-theme.js';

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
  AURORA_TOKENS_REQUIRED,
  AURORA_STYLES_CSS,
  definedAuroraStageManifest,
  ATELIER_TOKENS_REQUIRED,
  ATELIER_STYLES_CSS,
  atelierOsWorkspaceManifest,
  KINETIX_TOKENS_REQUIRED,
  KINETIX_STYLES_CSS,
  kinetixComputeStudioManifest,
  AETHER_TOKENS_REQUIRED,
  AETHER_STYLES_CSS,
  aetherSpatialEditorialManifest,
  SCROLLTIDE_TOKENS_REQUIRED,
  SCROLLTIDE_STYLES_CSS,
  scrolltideTactileStudioManifest,
  UI_MOMENTS_TOKENS_REQUIRED,
  UI_MOMENTS_STYLES_CSS,
  uiMomentsMatrixManifest,
  LINEAR_TOKENS_REQUIRED,
  LINEAR_STYLES_CSS,
  linearIssueWorkspaceManifest,
  SCREEN_STUDIO_TOKENS_REQUIRED,
  SCREEN_STUDIO_STYLES_CSS,
  screenStudioEditorManifest,
  FAMILY_TOKENS_REQUIRED,
  FAMILY_STYLES_CSS,
  familyWalletWorkspaceManifest,
  POOLSUITE_TOKENS_REQUIRED,
  POOLSUITE_STYLES_CSS,
  poolsuiteRetroDesktopManifest,
  AXIOM_TOKENS_REQUIRED,
  AXIOM_STYLES_CSS,
  axiomTelemetryHudManifest,
  RESEND_TOKENS_REQUIRED,
  RESEND_STYLES_CSS,
  resendDevConsoleManifest,
  RAYCAST_TOKENS_REQUIRED,
  RAYCAST_STYLES_CSS,
  raycastCommandHudManifest,
  NOTHING_TOKENS_REQUIRED,
  NOTHING_STYLES_CSS,
  nothingDotHudManifest,
  RAUNO_TOKENS_REQUIRED,
  RAUNO_STYLES_CSS,
  raunoCraftLabManifest,
  AMIE_TOKENS_REQUIRED,
  AMIE_STYLES_CSS,
  amieCollabWorkspaceManifest,
  WEEKSYNC_TOKENS_REQUIRED,
  WEEKSYNC_STYLES_CSS,
  weeksyncPaperWorkspaceManifest,
  DAYLIGHT_TOKENS_REQUIRED,
  DAYLIGHT_STYLES_CSS,
  daylightEinkWorkspaceManifest,
  KNOB_TOKENS_REQUIRED,
  KNOB_STYLES_CSS,
  knobHardwareShowcaseManifest,
  NOGOOD_TOKENS_REQUIRED,
  NOGOOD_STYLES_CSS,
  nogoodBrutalSiteManifest,
  FLUXBEAM_TOKENS_REQUIRED,
  FLUXBEAM_STYLES_CSS,
  fluxbeamKinetixWorkspaceManifest,
  DATA_CHARTS_TOKENS_REQUIRED,
  DATA_CHARTS_STYLES_CSS,
  dataChartsGalleryManifest,
  LIVE_ACTIVITIES_TOKENS_REQUIRED,
  LIVE_ACTIVITIES_STYLES_CSS,
  liveActivitiesWallManifest,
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
  definedAuroraStageManifest,
  atelierOsWorkspaceManifest,
  kinetixComputeStudioManifest,
  aetherSpatialEditorialManifest,
  scrolltideTactileStudioManifest,
  uiMomentsMatrixManifest,
  linearIssueWorkspaceManifest,
  screenStudioEditorManifest,
  familyWalletWorkspaceManifest,
  poolsuiteRetroDesktopManifest,
  axiomTelemetryHudManifest,
  resendDevConsoleManifest,
  raycastCommandHudManifest,
  nothingDotHudManifest,
  raunoCraftLabManifest,
  amieCollabWorkspaceManifest,
  weeksyncPaperWorkspaceManifest,
  daylightEinkWorkspaceManifest,
  knobHardwareShowcaseManifest,
  nogoodBrutalSiteManifest,
  fluxbeamKinetixWorkspaceManifest,
  dataChartsGalleryManifest,
  liveActivitiesWallManifest,
  morphActionButtonManifest,
  blurTextMorphManifest,
  onboardingChecklistManifest,
  otpMorphInputManifest,
  sdkCodeSwitcherManifest,
  inlineStackConfirmManifest,
  commuteRouteSwitcherManifest,
  holographicCheckoutCardManifest,
  coverDropImporterManifest,
  weatherCurveScrubberManifest,
  fluidAccordionManifest,
  subscriptionPausePickerManifest,
  tabGroupBarManifest,
  breadcrumbFileExplorerManifest,
  aiStreamCitationsManifest,
  secretKeyMaskRowManifest,
  frostedFolderArchiveManifest,
  inlineRewriteDraftManifest,
  ...WORK_COMPONENT_MANIFESTS,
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
  '@kaiwu/defined-aurora-stage': DefinedAuroraStage,
  '@kaiwu/atelier-os-workspace': AtelierOsWorkspace,
  '@kaiwu/kinetix-compute-studio': KinetixComputeStudio,
  '@kaiwu/aether-spatial-editorial': AetherSpatialEditorial,
  '@kaiwu/scrolltide-tactile-studio': ScrolltideTactileStudio,
  '@kaiwu/ui-moments-matrix': UiMomentsMatrix,
  '@kaiwu/linear-issue-workspace': LinearIssueWorkspace,
  '@kaiwu/screen-studio-editor': ScreenStudioEditor,
  '@kaiwu/family-wallet-workspace': FamilyWalletWorkspace,
  '@kaiwu/poolsuite-retro-desktop': PoolsuiteRetroDesktop,
  '@kaiwu/axiom-telemetry-hud': AxiomTelemetryHud,
  '@kaiwu/resend-dev-console': ResendDevConsole,
  '@kaiwu/raycast-command-hud': RaycastCommandHud,
  '@kaiwu/nothing-dot-hud': NothingDotHud,
  '@kaiwu/rauno-craft-lab': RaunoCraftLab,
  '@kaiwu/amie-collab-workspace': AmieCollabWorkspace,
  '@kaiwu/weeksync-paper-workspace': WeeksyncPaperWorkspace,
  '@kaiwu/daylight-eink-workspace': DaylightEinkWorkspace,
  '@kaiwu/knob-hardware-showcase': KnobHardwareShowcase,
  '@kaiwu/nogood-brutal-site': NogoodBrutalSite,
  '@kaiwu/fluxbeam-kinetix-workspace': FluxbeamKinetixWorkspace,
  '@kaiwu/data-charts-gallery': DataChartsGallery,
  '@kaiwu/live-activities-wall': LiveActivitiesWall,
  '@kaiwu/morph-action-button': MorphActionButton,
  '@kaiwu/blur-text-morph': BlurTextMorph,
  '@kaiwu/onboarding-checklist': OnboardingChecklist,
  '@kaiwu/otp-morph-input': OtpMorphInput,
  '@kaiwu/sdk-code-switcher': SdkCodeSwitcher,
  '@kaiwu/inline-stack-confirm': InlineStackConfirm,
  '@kaiwu/commute-route-switcher': CommuteRouteSwitcher,
  '@kaiwu/holographic-checkout-card': HolographicCheckoutCard,
  '@kaiwu/cover-drop-importer': CoverDropImporter,
  '@kaiwu/weather-curve-scrubber': WeatherCurveScrubber,
  '@kaiwu/fluid-accordion': FluidAccordion,
  '@kaiwu/subscription-pause-picker': SubscriptionPausePicker,
  '@kaiwu/tab-group-bar': TabGroupBar,
  '@kaiwu/breadcrumb-file-explorer': BreadcrumbFileExplorer,
  '@kaiwu/ai-stream-citations': AiStreamCitations,
  '@kaiwu/secret-key-mask-row': SecretKeyMaskRow,
  '@kaiwu/frosted-folder-archive': FrostedFolderArchive,
  '@kaiwu/inline-rewrite-draft': InlineRewriteDraft,
  '@kaiwu/mo-revenue-trend': MoRevenueTrend,
  '@kaiwu/mo-metric-grid': MoMetricGrid,
  '@kaiwu/mo-agenda': MoAgenda,
  '@kaiwu/mo-target-bars': MoTargetBars,
  '@kaiwu/mo-pipeline': MoPipeline,
  '@kaiwu/mo-seller-ranking': MoSellerRanking,
  '@kaiwu/mo-deal-editor': MoDealEditor,
  '@kaiwu/sculpt-card-stack': SculptCardStack,
  '@kaiwu/sculpt-score-dial': SculptScoreDial,
  '@kaiwu/sculpt-factor-grid': SculptFactorGrid,
  '@kaiwu/sculpt-score-growth': SculptScoreGrowth,
  '@kaiwu/sculpt-balance': SculptBalance,
  '@kaiwu/sculpt-offers': SculptOffers,
  '@kaiwu/sculpt-utilization': SculptUtilization,
  '@kaiwu/studio-glass-nav': StudioGlassNav,
  '@kaiwu/studio-space-switcher': StudioSpaceSwitcher,
  '@kaiwu/studio-command-search': StudioCommandSearch,
  '@kaiwu/studio-project-grid': StudioProjectGrid,
  '@kaiwu/studio-activity-feed': StudioActivityFeed,
  '@kaiwu/studio-metric-strip': StudioMetricStrip,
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
  '@kaiwu/defined-aurora-stage': AURORA_STYLES_CSS,
  '@kaiwu/atelier-os-workspace': ATELIER_STYLES_CSS,
  '@kaiwu/kinetix-compute-studio': KINETIX_STYLES_CSS,
  '@kaiwu/aether-spatial-editorial': AETHER_STYLES_CSS,
  '@kaiwu/scrolltide-tactile-studio': SCROLLTIDE_STYLES_CSS,
  '@kaiwu/ui-moments-matrix': UI_MOMENTS_STYLES_CSS,
  '@kaiwu/linear-issue-workspace': LINEAR_STYLES_CSS,
  '@kaiwu/screen-studio-editor': SCREEN_STUDIO_STYLES_CSS,
  '@kaiwu/family-wallet-workspace': FAMILY_STYLES_CSS,
  '@kaiwu/poolsuite-retro-desktop': POOLSUITE_STYLES_CSS,
  '@kaiwu/axiom-telemetry-hud': AXIOM_STYLES_CSS,
  '@kaiwu/resend-dev-console': RESEND_STYLES_CSS,
  '@kaiwu/raycast-command-hud': RAYCAST_STYLES_CSS,
  '@kaiwu/nothing-dot-hud': NOTHING_STYLES_CSS,
  '@kaiwu/rauno-craft-lab': RAUNO_STYLES_CSS,
  '@kaiwu/amie-collab-workspace': AMIE_STYLES_CSS,
  '@kaiwu/weeksync-paper-workspace': WEEKSYNC_STYLES_CSS,
  '@kaiwu/daylight-eink-workspace': DAYLIGHT_STYLES_CSS,
  '@kaiwu/knob-hardware-showcase': KNOB_STYLES_CSS,
  '@kaiwu/nogood-brutal-site': NOGOOD_STYLES_CSS,
  '@kaiwu/fluxbeam-kinetix-workspace': FLUXBEAM_STYLES_CSS,
  '@kaiwu/data-charts-gallery': DATA_CHARTS_STYLES_CSS,
  '@kaiwu/live-activities-wall': LIVE_ACTIVITIES_STYLES_CSS,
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
      const hay = [item.id, item.slug, item.name, item.description, item.category,
        item.defaultEuRole, item.sourceWorkId].join(' ').toLowerCase();
      if (!hay.includes(q) && !item.sourceWorkId?.replaceAll('-', '').includes(q.replace(/[- ]/g, ''))) return false;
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
  DefinedAuroraStage,
  AtelierOsWorkspace,
  KinetixComputeStudio,
  AetherSpatialEditorial,
  ScrolltideTactileStudio,
  UiMomentsMatrix,
  LinearIssueWorkspace,
  ScreenStudioEditor,
  FamilyWalletWorkspace,
  PoolsuiteRetroDesktop,
  AxiomTelemetryHud,
  ResendDevConsole,
  RaycastCommandHud,
  NothingDotHud,
  RaunoCraftLab,
  AmieCollabWorkspace,
  WeeksyncPaperWorkspace,
  DaylightEinkWorkspace,
  KnobHardwareShowcase,
  NogoodBrutalSite,
  FluxbeamKinetixWorkspace,
  DataChartsGallery,
  LiveActivitiesWall,
  MorphActionButton,
  BlurTextMorph,
  OnboardingChecklist,
  OtpMorphInput,
  SdkCodeSwitcher,
  InlineStackConfirm,
  CommuteRouteSwitcher,
  HolographicCheckoutCard,
  CoverDropImporter,
  WeatherCurveScrubber,
  FluidAccordion,
  SubscriptionPausePicker,
  TabGroupBar,
  BreadcrumbFileExplorer,
  AiStreamCitations,
  SecretKeyMaskRow,
  FrostedFolderArchive,
  InlineRewriteDraft,
  MoRevenueTrend,
  MoMetricGrid,
  MoAgenda,
  MoTargetBars,
  MoPipeline,
  MoSellerRanking,
  MoDealEditor,
  SculptCardStack,
  SculptScoreDial,
  SculptFactorGrid,
  SculptScoreGrowth,
  SculptBalance,
  SculptOffers,
  SculptUtilization,
  StudioGlassNav,
  StudioSpaceSwitcher,
  StudioCommandSearch,
  StudioProjectGrid,
  StudioActivityFeed,
  StudioMetricStrip,
};
