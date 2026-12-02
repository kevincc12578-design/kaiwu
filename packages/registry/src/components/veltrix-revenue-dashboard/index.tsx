import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import {
  cancelFlipAnimations,
  captureChildRects,
  isVeltrixLayoutId,
  playFlipFromRects,
  type VeltrixLayoutId,
} from '../../internal/layout-engine.js';
import {
  applyDocumentTheme,
  isVeltrixPaletteId,
  isVeltrixThemeMode,
  type VeltrixPaletteId,
  type VeltrixThemeMode,
} from '../../internal/theme-engine.js';
import {
  VELTRIX_MONTHLY_TARGET,
  VELTRIX_MOVEMENTS,
  VELTRIX_PERIODS,
  VELTRIX_PIPELINE_VIEWS,
  VELTRIX_REVENUE_SERIES,
  animateMetricText,
  computePaybackBars,
  computeSpectrumBars,
  filterMovements,
  formatDollars,
  formatSignedDollars,
  isVeltrixRangeId,
  type RevenueMixColumn,
  type VeltrixMovementFilter,
  type VeltrixRangeId,
} from '../../internal/veltrix-metrics.js';
import { useReducedMotion } from '../../shared/hooks.js';
import { VELTRIX_STYLES_CSS } from './styles.js';
import {
  VeltrixHeroMrrCard,
  VeltrixKpiPair,
  VeltrixMovementsCard,
  VeltrixNrrCard,
  VeltrixPaybackCard,
  VeltrixTargetsPair,
} from './VeltrixCards.js';
import { VeltrixPipelineCard, VeltrixRevenueMixCard } from './VeltrixCharts.js';
import { VeltrixCustomizeDialog } from './VeltrixCustomizeDialog.js';
import { VeltrixSvgSprites } from './VeltrixIcons.js';
import { VeltrixTopbar } from './VeltrixTopbar.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface VeltrixRevenueDashboardProps {
  euId?: string;
  palette?: VeltrixPaletteId | string;
  layout?: VeltrixLayoutId | string;
  range?: VeltrixRangeId | string;
  theme?: VeltrixThemeMode | string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function readNarrativeString(
  semanticContent: SemanticContentPayload | undefined,
  key: string,
  fallback: string,
): string {
  const raw = semanticContent?.narrativeAtoms?.[key];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : fallback;
}

function downloadCsv(
  name: string,
  range: VeltrixRangeId,
  rows: ReadonlyArray<ReadonlyArray<string | number>>,
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') {
    return;
  }
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `veltrix-${name}-${range.toLowerCase()}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function VeltrixRevenueDashboard({
  euId = 'eu_L0_vx_workspace',
  palette: paletteProp = 'ember',
  layout: layoutProp = 'classic',
  range: rangeProp = '30D',
  theme: themeProp = 'dark',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  semanticContent,
}: VeltrixRevenueDashboardProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const narrativeBrand = readNarrativeString(semanticContent, 'vx.narrative.brand', 'Veltrix');
  const narrativeHeroTitle = readNarrativeString(
    semanticContent,
    'vx.narrative.hero_title',
    'Total net MRR',
  );
  const narrativePeriodInsight = readNarrativeString(
    semanticContent,
    'vx.narrative.period_insight',
    '',
  );

  const initialPalette: VeltrixPaletteId = isVeltrixPaletteId(paletteProp) ? paletteProp : 'ember';
  const initialLayout: VeltrixLayoutId = isVeltrixLayoutId(layoutProp) ? layoutProp : 'classic';
  const initialRange: VeltrixRangeId = isVeltrixRangeId(rangeProp) ? rangeProp : '30D';
  const initialTheme: VeltrixThemeMode = isVeltrixThemeMode(themeProp) ? themeProp : 'dark';

  const [palette, setPalette] = useState<VeltrixPaletteId>(initialPalette);
  const [layout, setLayout] = useState<VeltrixLayoutId>(initialLayout);
  const [range, setRange] = useState<VeltrixRangeId>(initialRange);
  const [theme, setTheme] = useState<VeltrixThemeMode>(initialTheme);
  const [activeNav, setActiveNav] = useState<string>('Overview');
  const [pipelineViewIndex, setPipelineViewIndex] = useState<number>(0);
  const [monthCount, setMonthCount] = useState<6 | 12>(6);
  const [movementFilter, setMovementFilter] = useState<VeltrixMovementFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dialogOpen, setDialogOpen] = useState<boolean>(false);
  const [hasUnreadNotification, setHasUnreadNotification] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string>('');
  const [toastVisible, setToastVisible] = useState<boolean>(false);

  const topbarRef = useRef<HTMLElement | null>(null);
  const dashboardRef = useRef<HTMLElement | null>(null);
  const customizeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sixMonthButtonRef = useRef<HTMLButtonElement | null>(null);
  const mrrTextRef = useRef<HTMLSpanElement | null>(null);

  const pendingFlipRectsRef = useRef<Map<string, DOMRect> | null>(null);
  const prevMrrRef = useRef<number>(VELTRIX_PERIODS[initialRange].mrr);
  const initialMrrLabelRef = useRef<string>(formatDollars(VELTRIX_PERIODS[initialRange].mrr));
  const toastTimerRef = useRef<number | null>(null);
  const prevAppliedRef = useRef<{
    palette?: VeltrixPaletteId;
    theme?: VeltrixThemeMode;
    layout?: VeltrixLayoutId;
  }>({});

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (typeof window === 'undefined') return;
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 2700);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
      cancelFlipAnimations(dashboardRef.current);
    };
  }, []);

  // Fallback style injection only when mounted standalone without compiler stylesheet.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (
      document.getElementById('kaiwu-veltrix-styles') ||
      document.querySelector('style[data-veltrix-styles]')
    ) {
      return;
    }
    const resolvedBg = getComputedStyle(document.documentElement).getPropertyValue('--vx-bg').trim();
    if (resolvedBg) return;
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-veltrix-styles', 'runtime');
    styleEl.textContent = VELTRIX_STYLES_CSS;
    document.head.append(styleEl);
  }, []);

  useEffect(() => {
    if (isVeltrixPaletteId(paletteProp)) setPalette(paletteProp);
  }, [paletteProp]);

  useEffect(() => {
    if (isVeltrixThemeMode(themeProp)) setTheme(themeProp);
  }, [themeProp]);

  useEffect(() => {
    if (isVeltrixRangeId(rangeProp)) setRange(rangeProp);
  }, [rangeProp]);

  const prevLayoutPropRef = useRef<VeltrixLayoutId>(initialLayout);

  useEffect(() => {
    if (isVeltrixLayoutId(layoutProp) && layoutProp !== prevLayoutPropRef.current) {
      prevLayoutPropRef.current = layoutProp;
      if (dashboardRef.current && !reducedMotion) {
        pendingFlipRectsRef.current = captureChildRects(dashboardRef.current);
      }
      setLayout(layoutProp);
    }
  }, [layoutProp, reducedMotion]);

  // Apply only changed document theme/palette/layout attributes so external data-theme toggles stay intact.
  useIsomorphicLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = prevAppliedRef.current;
    const patch: { palette?: VeltrixPaletteId; theme?: VeltrixThemeMode; layout?: VeltrixLayoutId } = {};
    if (prev.palette !== palette) {
      patch.palette = palette;
      prev.palette = palette;
    }
    if (prev.theme !== theme) {
      if (prev.theme !== undefined || !document.documentElement.dataset.theme) {
        patch.theme = theme;
      }
      prev.theme = theme;
    }
    if (prev.layout !== layout) {
      patch.layout = layout;
      prev.layout = layout;
    }
    if (patch.palette || patch.theme || patch.layout) {
      applyDocumentTheme(document, patch);
    }

    const container = dashboardRef.current;
    const firstRects = pendingFlipRectsRef.current;
    if (container && firstRects) {
      pendingFlipRectsRef.current = null;
      playFlipFromRects(container, firstRects, { durationMs: 460, reducedMotion });
    }
  }, [palette, theme, layout, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) cancelFlipAnimations(dashboardRef.current);
  }, [reducedMotion]);

  // Reflect contract-driven narrative overrides in visible headings without altering default layout geometry.
  useIsomorphicLayoutEffect(() => {
    const brandSpan = topbarRef.current?.querySelector<HTMLSpanElement>('.vx-brand > span');
    if (brandSpan && brandSpan.textContent !== narrativeBrand) {
      brandSpan.textContent = narrativeBrand;
    }
    const heroHeading = dashboardRef.current?.querySelector<HTMLElement>('#vx-hero-title');
    if (heroHeading && heroHeading.textContent !== narrativeHeroTitle) {
      heroHeading.textContent = narrativeHeroTitle;
    }
  }, [narrativeBrand, narrativeHeroTitle]);

  const period = VELTRIX_PERIODS[range];

  useEffect(() => {
    const from = prevMrrRef.current;
    const to = period.mrr;
    prevMrrRef.current = to;
    return animateMetricText(mrrTextRef.current, from, to, formatDollars, {
      durationMs: 520,
      reducedMotion,
    });
  }, [period.mrr, reducedMotion]);

  const spectrumBars = useMemo(() => computeSpectrumBars(range), [range]);
  const paybackBars = useMemo(() => computePaybackBars(range), [range]);
  const filteredMovements = useMemo(
    () => filterMovements(VELTRIX_MOVEMENTS, { filter: movementFilter, query: searchQuery }),
    [movementFilter, searchQuery],
  );

  const applyLayoutWithFlip = useCallback(
    (nextLayout: VeltrixLayoutId, label?: string) => {
      if (nextLayout !== layout) {
        if (dashboardRef.current && !reducedMotion) {
          pendingFlipRectsRef.current = captureChildRects(dashboardRef.current);
        }
        setLayout(nextLayout);
      }
      if (label) showToast(`Layout: ${label}`);
    },
    [layout, reducedMotion, showToast],
  );

  const handleExportSnapshot = () => {
    downloadCsv('snapshot', range, [
      ['Period', 'Net MRR', 'ARR', 'Active signups', 'Trial to paid (%)', 'Payback days', 'Monthly target', 'Expansion MRR', 'NRR (%)'],
      [range, period.mrr, period.mrr * 12, period.signups, period.conversion, period.payback, VELTRIX_MONTHLY_TARGET, period.expansion, period.nrr],
    ]);
    showToast(`Revenue snapshot · ${range} · ${formatDollars(period.mrr)} MRR`);
  };

  const handleExportPipeline = () => {
    const view = VELTRIX_PIPELINE_VIEWS[pipelineViewIndex] ?? VELTRIX_PIPELINE_VIEWS[0]!;
    const shares = period.pipelineShares[pipelineViewIndex] ?? period.pipelineShares[0];
    downloadCsv(`pipeline-${view.key}`, range, [
      ['Group', 'Share (%)'],
      ...view.labels.map((label, index) => [label, shares[index] ?? 0]),
    ]);
    showToast(`Pipeline breakdown · ${range}`);
  };

  const handleExportMix = (columns: readonly RevenueMixColumn[]) => {
    downloadCsv('revenue-mix', range, [
      ['Month', ...VELTRIX_REVENUE_SERIES.map((item) => item.label), 'Total'],
      ...columns.map((col) => [col.label, ...col.amounts, col.total]),
    ]);
    showToast(`Revenue mix · ${monthCount} months`);
  };

  const handleReset = () => {
    setPalette('ember');
    applyLayoutWithFlip('classic');
    setRange('30D');
    setSearchQuery('');
    setMovementFilter('all');
    showToast('Ember · Classic · 30D');
  };

  return (
    <div className="vx-workspace-shell">
      <VeltrixSvgSprites />
      <div
        className="vx-workspace"
        data-eu-id={euId}
        data-eu-role="application"
        data-eu-mutable="SLOT_ONLY"
        data-low-gpu={String(Boolean(lowGpu))}
        data-semantic-brand={narrativeBrand}
        data-semantic-hero={narrativeHeroTitle}
        aria-description={narrativePeriodInsight || undefined}
      >
        <VeltrixTopbar
          topbarRef={topbarRef}
          searchInputRef={searchInputRef}
          customizeTriggerRef={customizeTriggerRef}
          brandLabel={narrativeBrand}
          activeNav={activeNav}
          range={range}
          searchQuery={searchQuery}
          dialogOpen={dialogOpen}
          hasUnreadNotification={hasUnreadNotification}
          onSelectNav={(navId) => {
            setActiveNav(navId);
            showToast(navId);
          }}
          onSelectRange={setRange}
          onSearchChange={setSearchQuery}
          onExportSnapshot={handleExportSnapshot}
          onOpenNotifications={() => {
            const newest = VELTRIX_MOVEMENTS[0]!;
            setHasUnreadNotification(false);
            showToast(`${newest.name} · ${formatSignedDollars(newest.amount)} · ${newest.time}`);
          }}
          onToggleCustomize={() => setDialogOpen((prev) => !prev)}
        />

        <main
          ref={dashboardRef}
          className="vx-dashboard"
          id="vx-dashboard"
          data-eu-id="eu_L1_vx_dashboard"
          data-eu-mutable="OPEN"
        >
          <VeltrixKpiPair period={period} />

          <VeltrixTargetsPair
            period={period}
            onInspectTarget={() => {
              const remaining = VELTRIX_MONTHLY_TARGET - period.mrr;
              showToast(
                remaining > 0 ? `${formatDollars(remaining)} to monthly target` : 'Monthly target reached',
              );
            }}
          />

          <VeltrixHeroMrrCard
            range={range}
            period={period}
            heroTitle={narrativeHeroTitle}
            periodInsight={narrativePeriodInsight || undefined}
            mrrTextRef={mrrTextRef}
            initialMrrLabel={initialMrrLabelRef.current}
            spectrumBars={spectrumBars}
            onInspectMix={() => sixMonthButtonRef.current?.focus()}
          />

          <VeltrixPipelineCard
            range={range}
            pipelineViewIndex={pipelineViewIndex}
            onSelectPipelineView={setPipelineViewIndex}
            onExportPipeline={handleExportPipeline}
          />

          <VeltrixRevenueMixCard
            range={range}
            monthCount={monthCount}
            onChangeMonthCount={setMonthCount}
            onExportMix={handleExportMix}
            sixMonthButtonRef={sixMonthButtonRef}
          />

          <VeltrixMovementsCard
            movementFilter={movementFilter}
            filteredMovements={filteredMovements}
            onSelectFilter={setMovementFilter}
            onFocusSearch={() => searchInputRef.current?.focus()}
          />

          <VeltrixNrrCard
            period={period}
            onInspectCohort={() => {
              const base = (period.nrr - period.retentionGain).toFixed(1);
              showToast(`${period.cohort} · ${base}% → ${period.nrr.toFixed(1)}%`);
            }}
          />

          <VeltrixPaybackCard period={period} paybackBars={paybackBars} />
        </main>

        <VeltrixCustomizeDialog
          open={dialogOpen}
          palette={palette}
          layout={layout}
          triggerRef={customizeTriggerRef}
          topbarRef={topbarRef}
          dashboardRef={dashboardRef}
          onClose={() => setDialogOpen(false)}
          onReset={handleReset}
          onSelectPalette={(nextPalette, label) => {
            setPalette(nextPalette);
            showToast(`Palette: ${label}`);
          }}
          onSelectLayout={(nextLayout, label) => applyLayoutWithFlip(nextLayout, label)}
        />

        <div
          className="vx-toast"
          id="vx-toast"
          data-eu-id="eu_L1_vx_toast"
          data-eu-mutable="OPEN"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-visible={toastVisible ? 'true' : 'false'}
        >
          {toastMessage}
        </div>
      </div>
    </div>
  );
}

export default VeltrixRevenueDashboard;
