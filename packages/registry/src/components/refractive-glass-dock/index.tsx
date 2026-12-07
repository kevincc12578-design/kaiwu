import React, { useEffect, useId, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import { useDockStyles } from './styles.js';

export { REFRACTIVE_GLASS_DOCK_CSS } from './styles.js';
export {
  OrbitProgressArc,
  SlidingSegmentedControl,
  useGlassSheen,
  type OrbitProgressArcProps,
  type SegmentedOption,
  type SlidingSegmentedControlProps,
} from './glass-primitives.js';

export interface DockRouteItem {
  readonly id: string;
  readonly label: string;
  readonly icon: React.ReactNode;
  readonly euId: string;
  readonly badge?: number | string;
  readonly badgeTone?: 'neutral' | 'hot' | 'accent';
  readonly disabled?: boolean;
}

export interface DockRouteGroup {
  readonly id: string;
  readonly label?: string;
  readonly euId: string;
  readonly showHeader?: boolean;
  readonly items: readonly DockRouteItem[];
}

export interface DockSearchAction {
  readonly label: string;
  readonly shortcut?: string;
  readonly icon?: React.ReactNode;
  readonly euId: string;
  readonly onClick: () => void;
}

export interface DockPhysicsConfig {
  readonly kernel?: 'gaussian' | 'smoothstep';
  readonly radiusPx?: number;
  readonly maxScale?: number;
  readonly backplateScaleGain?: number;
}

export interface RefractiveGlassDockProps {
  readonly euId?: string;
  readonly navEuId?: string;
  readonly groups: readonly DockRouteGroup[];
  readonly activeRouteId: string;
  readonly onSelectRoute: (routeId: string) => void;
  readonly mode?: 'collapsible-sidebar' | 'icon-rail';
  readonly collapsed?: boolean;
  readonly onToggleCollapse?: (next: boolean) => void;
  readonly collapseToggleEuId?: string;
  readonly collapseLabels?: { readonly expand: string; readonly collapse: string };
  readonly brandSlot?: React.ReactNode;
  readonly brandEuId?: string;
  readonly searchAction?: DockSearchAction;
  readonly footerSlot?: React.ReactNode;
  readonly footerEuId?: string;
  readonly physics?: DockPhysicsConfig;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

const DEFAULT_MAGNIFY_GAIN = 0.28;
const DEFAULT_COLLAPSE_LABELS = { expand: 'Expand navigation', collapse: 'Collapse navigation' };

function DockGlyph({ path }: { path: string }): React.ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

function defaultGroups(prefix: string): readonly DockRouteGroup[] {
  return [
    {
      id: 'overview',
      label: 'Overview',
      euId: `${prefix}-overview`,
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          euId: `${prefix}-dashboard`,
          icon: <DockGlyph path="M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z" />,
        },
        {
          id: 'activity',
          label: 'Activity',
          euId: `${prefix}-activity`,
          icon: <DockGlyph path="M3 12h4l3-6 4 12 3-6h4" />,
        },
      ],
    },
    {
      id: 'telemetry',
      label: 'Telemetry',
      euId: `${prefix}-telemetry`,
      items: [
        {
          id: 'signals',
          label: 'Signals',
          euId: `${prefix}-signals`,
          icon: <DockGlyph path="M4 20v-4m5 4v-7m5 7V9m5 11V4" />,
        },
        {
          id: 'events',
          label: 'Events',
          euId: `${prefix}-events`,
          icon: <DockGlyph path="M6 4h12v16H6z M9 8h6m-6 4h6m-6 4h3" />,
        },
      ],
    },
  ];
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

function clearProximity(nav: HTMLElement): void {
  for (const icon of nav.querySelectorAll<HTMLElement>('.kw-rg-dock-icon')) {
    icon.style.removeProperty('--kw-dock-scale');
  }
  for (const backplate of nav.querySelectorAll<HTMLElement>('.kw-rg-dock-backplate')) {
    backplate.style.removeProperty('--kw-dock-backplate-scale');
    backplate.style.removeProperty('--kw-dock-backplate-opacity');
  }
}

type DockRenderProps = Partial<RefractiveGlassDockProps> & { readonly magnifyGain?: number };

export function RefractiveGlassDock({
  euId,
  navEuId,
  groups: groupsProp,
  activeRouteId: activeRouteIdProp,
  onSelectRoute,
  mode = 'collapsible-sidebar',
  collapsed: collapsedProp,
  onToggleCollapse,
  collapseToggleEuId,
  collapseLabels = DEFAULT_COLLAPSE_LABELS,
  brandSlot,
  brandEuId,
  searchAction,
  footerSlot,
  footerEuId,
  physics,
  ariaLabel = 'Navigation',
  className,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  magnifyGain,
}: DockRenderProps = {}): React.ReactElement {
  useDockStyles();
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const instanceId = useId();
  const navId = `${instanceId}-navigation`;
  const navRef = useRef<HTMLElement>(null);
  const [localActiveRoute, setLocalActiveRoute] = useState<string>();
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const groups = groupsProp ?? defaultGroups(instanceId);
  const collapsed = collapsedProp ?? localCollapsed;
  const availableRoutes = groups.flatMap((group) => group.items).filter((item) => !item.disabled);
  const activeRouteId = activeRouteIdProp ?? (
    availableRoutes.find((item) => item.id === localActiveRoute) ?? availableRoutes[0]
  )?.id;
  const magnetic = (mode === 'icon-rail' || collapsed) && !reducedMotion;
  const kernel = physics?.kernel ?? 'gaussian';
  const radius = Math.max(1, finiteOr(physics?.radiusPx, 46));
  const gain = clamp(finiteOr(magnifyGain, DEFAULT_MAGNIFY_GAIN), 0, 0.45);
  const maxScale = finiteOr(physics?.maxScale, 1 + gain);
  const backplateScaleGain = finiteOr(physics?.backplateScaleGain, 0.12);

  useEffect(() => {
    if (!magnetic && navRef.current) clearProximity(navRef.current);
  }, [magnetic]);

  function onNavPointerMove(event: React.PointerEvent<HTMLElement>): void {
    if (!magnetic || event.pointerType === 'touch') return;

    const { clientX, clientY, currentTarget } = event;
    const routes = currentTarget.querySelectorAll<HTMLButtonElement>('.kw-rg-dock-route');
    // Measure button centers before applying transforms to their children.
    const influences = Array.from(routes, (button) => {
      if (button.disabled) return 0;
      const rect = button.getBoundingClientRect();
      const distance = Math.hypot(clientX - rect.left - rect.width / 2, clientY - rect.top - rect.height / 2);
      if (kernel === 'gaussian') return Math.exp(-0.5 * (distance / radius) ** 2);

      const t = clamp(1 - distance / radius, 0, 1);
      return t * t * (3 - 2 * t);
    });

    routes.forEach((button, index) => {
      const influence = influences[index] ?? 0;
      const scale = 1 + (maxScale - 1) * influence;
      const icon = button.querySelector<HTMLElement>('.kw-rg-dock-icon');
      const backplate = button.querySelector<HTMLElement>('.kw-rg-dock-backplate');
      icon?.style.setProperty('--kw-dock-scale', String(scale));
      backplate?.style.setProperty('--kw-dock-backplate-scale', String(1 + backplateScaleGain * influence));
      backplate?.style.setProperty('--kw-dock-backplate-opacity', String(influence));
    });
  }

  return (
    <aside
      data-eu-id={euId}
      className={className ? `kw-rg-dock ${className}` : 'kw-rg-dock'}
      data-dock-mode={mode}
      data-collapsed={collapsed}
      data-reduced-motion={reducedMotion}
      data-low-gpu={lowGpu}
    >
      {(brandSlot != null || onToggleCollapse) && (
        <div className="kw-rg-dock-header">
          {brandSlot != null && <div className="kw-rg-dock-brand" data-eu-id={brandEuId}>{brandSlot}</div>}
          {onToggleCollapse && (
            <button
              type="button"
              className="kw-rg-dock-action kw-rg-dock-toggle"
              data-eu-id={collapseToggleEuId}
              data-state={collapsed ? 'collapsed' : 'expanded'}
              aria-expanded={!collapsed}
              aria-controls={navId}
              aria-label={collapsed ? collapseLabels.expand : collapseLabels.collapse}
              title={collapsed ? collapseLabels.expand : collapseLabels.collapse}
              onClick={() => {
                if (collapsedProp === undefined) setLocalCollapsed(!collapsed);
                onToggleCollapse(!collapsed);
              }}
            >
              <span className="kw-rg-dock-icon" aria-hidden="true">
                <DockGlyph path={collapsed ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />
              </span>
            </button>
          )}
        </div>
      )}
      {searchAction && (
        <button
          type="button"
          className="kw-rg-dock-action kw-rg-dock-search"
          data-eu-id={searchAction.euId}
          aria-label={searchAction.label}
          title={searchAction.label}
          onClick={searchAction.onClick}
        >
          <span className="kw-rg-dock-icon" aria-hidden="true">
            {searchAction.icon ?? <DockGlyph path="M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 5 5" />}
          </span>
          <span className="kw-rg-dock-label kw-dock-label">{searchAction.label}</span>
          {searchAction.shortcut && (
            <kbd className="kw-rg-dock-shortcut" aria-hidden="true">{searchAction.shortcut}</kbd>
          )}
        </button>
      )}
      <nav
        id={navId}
        ref={navRef}
        className="kw-rg-dock-nav"
        data-eu-id={navEuId}
        aria-label={ariaLabel}
        onPointerMove={onNavPointerMove}
        onPointerLeave={(event) => clearProximity(event.currentTarget)}
        onPointerCancel={(event) => clearProximity(event.currentTarget)}
        onScroll={(event) => clearProximity(event.currentTarget)}
      >
        {groups.map((group) => (
          <section key={group.id} className="kw-rg-dock-group" data-eu-id={group.euId} aria-label={group.label}>
            {group.showHeader !== false && group.label && (
              <p className="kw-rg-dock-group-title kw-dock-group-title">{group.label}</p>
            )}
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="kw-rg-dock-route"
                data-eu-id={item.euId}
                data-route={item.id}
                aria-current={activeRouteId === item.id ? 'page' : undefined}
                aria-label={item.label}
                aria-description={item.badge === undefined ? undefined : String(item.badge)}
                title={item.label}
                disabled={item.disabled}
                onClick={() => {
                  if (activeRouteIdProp === undefined) setLocalActiveRoute(item.id);
                  onSelectRoute?.(item.id);
                }}
              >
                <span className="kw-rg-dock-backplate" aria-hidden="true" />
                <span className="kw-rg-dock-icon" aria-hidden="true">{item.icon}</span>
                <span className="kw-rg-dock-label kw-dock-label">{item.label}</span>
                {item.badge !== undefined && (
                  <span className="kw-rg-dock-badge" data-tone={item.badgeTone ?? 'neutral'} aria-hidden="true">
                    {item.badge}
                  </span>
                )}
                <span className="kw-rg-dock-tip" aria-hidden="true">{item.label}</span>
              </button>
            ))}
          </section>
        ))}
      </nav>
      {footerSlot != null && <div className="kw-rg-dock-footer" data-eu-id={footerEuId}>{footerSlot}</div>}
    </aside>
  );
}
