import {
  KAIWU_FROZEN_SKINS,
  KAIWU_FROZEN_SKIN_CATALOG,
  applyDocumentThemeState,
} from '@kaiwu/theme-engine';
import { Layers, Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Eu3InspectorDrawer } from './components/Eu3InspectorDrawer.js';
import {
  Eu3RuntimeProvider,
  cx,
  useEu3RuntimeNodes,
  useRegisterEu3Component,
} from './components/eu3Runtime.js';
import type { AppShellProps } from './types.js';

function AppShellInner({
  brandTitle,
  brandSubtitle,
  brandMark,
  skin,
  onSkinChange,
  theme,
  onThemeChange,
  topBarCenter,
  topBarActions,
  navRail,
  navCollapsed = false,
  onNavCollapsedChange,
  drawer,
  toastSlot,
  euProjection = null,
  showEuInspectorTrigger = true,
  children,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: AppShellProps) {
  const defaultLabel = `${brandTitle} · 应用骨架`;
  const euAttrs = useRegisterEu3Component(
    'AppShell',
    {
      euId,
      euLabel: euLabel ?? defaultLabel,
      euEvidence,
      euMutability: euMutability ?? 'LOCKED',
      euLevel,
      euMetaSlot,
    },
    defaultLabel,
  );

  const runtimeNodes = useEu3RuntimeNodes();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      applyDocumentThemeState(document, { skin, theme });
    }
  }, [skin, theme]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  const hasSidebar = Boolean(navRail);
  const bodyClass = cx(
    'kwb-shell-body',
    !hasSidebar
      ? 'kwb-shell-body--no-sidebar'
      : navCollapsed && 'kwb-shell-body--collapsed',
  );

  const handleNavToggle = () => {
    const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;
    if (!isMobile && onNavCollapsedChange) {
      onNavCollapsedChange(!navCollapsed);
    } else {
      setMobileNavOpen((prev) => !prev);
    }
  };

  const euCount = euProjection ? euProjection.units.length : runtimeNodes.length;
  const isLight = theme === 'light';

  return (
    <div {...euAttrs} className="kwb-shell" data-skin={skin} data-theme={theme}>
      <header className="kwb-topbar">
        <div className="kwb-topbar-left">
          {hasSidebar && (
            <button
              type="button"
              className="kwb-btn kwb-btn--ghost kwb-btn--icon"
              aria-label={mobileNavOpen ? '关闭导航栏' : '切换导航栏'}
              aria-expanded={mobileNavOpen || !navCollapsed}
              onClick={handleNavToggle}
            >
              {mobileNavOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            </button>
          )}
          <div className="kwb-brand">
            <span className="kwb-brand-mark" aria-hidden="true">
              {brandMark ?? brandTitle.slice(0, 1)}
            </span>
            <span className="kwb-brand-name">{brandTitle}</span>
            {brandSubtitle && <span className="kwb-brand-tag">{brandSubtitle}</span>}
          </div>
        </div>

        <div className="kwb-topbar-center">{topBarCenter}</div>

        <div className="kwb-topbar-right">
          {onSkinChange && (
            <div className="kwb-skin-picker" role="group" aria-label="官方冻结皮肤切换">
              {KAIWU_FROZEN_SKINS.map((skinId) => {
                const meta = KAIWU_FROZEN_SKIN_CATALOG[skinId];
                const isActive = skinId === skin;
                return (
                  <button
                    key={skinId}
                    type="button"
                    aria-pressed={isActive}
                    title={meta.tagline}
                    className={cx('kwb-skin-btn', isActive && 'kwb-skin-btn--active')}
                    onClick={() => onSkinChange(skinId)}
                  >
                    <span className="kwb-skin-picker-dot" data-skin-swatch={skinId} aria-hidden="true" />
                    <span className="kwb-skin-picker-label">{meta.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {onThemeChange && (
            <button
              type="button"
              className="kwb-btn kwb-btn--ghost kwb-btn--icon"
              aria-label={isLight ? '切换至暗色模式' : '切换至亮色模式'}
              title={isLight ? '切换暗色' : '切换亮色'}
              onClick={() => onThemeChange(isLight ? 'dark' : 'light')}
            >
              {isLight ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}
            </button>
          )}

          {showEuInspectorTrigger && (
            <button
              type="button"
              className="kwb-btn kwb-btn--secondary kwb-btn--sm"
              aria-label="打开 EU 3.0 实时合成透视"
              onClick={() => setInspectorOpen(true)}
            >
              <Layers size={13} aria-hidden="true" />
              <span>EU 3.0</span>
              {euCount > 0 && <span className="kwb-mono">({euCount})</span>}
            </button>
          )}

          {topBarActions}
        </div>
      </header>

      <div className={bodyClass}>
        {hasSidebar && (
          <>
            <div
              className={cx('kwb-mobile-backdrop', mobileNavOpen && 'kwb-mobile-backdrop--visible')}
              aria-hidden="true"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside
              className={cx('kwb-sidebar', mobileNavOpen && 'kwb-sidebar--mobile-open')}
              aria-label="应用侧边栏"
              onClick={() => mobileNavOpen && setMobileNavOpen(false)}
            >
              {navRail}
            </aside>
          </>
        )}
        <main className="kwb-main">
          <div className="kwb-main-inner">{children}</div>
        </main>
      </div>

      {drawer}

      {showEuInspectorTrigger && (
        <Eu3InspectorDrawer
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          projection={euProjection}
          runtimeNodes={runtimeNodes}
          pageTitle={brandTitle}
        />
      )}

      {toastSlot}
    </div>
  );
}

export function AppShell(props: AppShellProps) {
  return (
    <Eu3RuntimeProvider>
      <AppShellInner {...props} />
    </Eu3RuntimeProvider>
  );
}

export const EuAppShell = AppShell;
