import {
  KAIWU_FROZEN_SKINS,
  KAIWU_FROZEN_SKIN_CATALOG,
  applyDocumentThemeState,
} from '@kaiwu/theme-engine';
import { Box, Check, Layers, Menu, Moon, Palette, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  inspectorMeta,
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
  const [mobile, setMobile] = useState(false);
  const navTrigger = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const palette = useRef<HTMLDivElement>(null);
  const paletteTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!paletteOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!palette.current?.contains(event.target as Node)) setPaletteOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPaletteOpen(false);
      paletteTrigger.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [paletteOpen]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      applyDocumentThemeState(document, { skin, theme });
    }
  }, [skin, theme]);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 768px)');
    const update = () => {
      setMobile(query.matches);
      if (!query.matches) setMobileNavOpen(false);
    };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    sidebar.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    const trigger = navTrigger.current;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      trigger?.focus();
    };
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
              ref={navTrigger}
              title={mobileNavOpen ? '关闭导航栏' : '切换导航栏'}
              aria-expanded={mobile ? mobileNavOpen : !navCollapsed}
              onClick={handleNavToggle}
            >
              {mobileNavOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            </button>
          )}
          <div className="kwb-brand">
            <span className={brandMark ? 'kwb-brand-mark' : 'kwb-brand-symbol'} aria-hidden="true">
              {brandMark ?? <Box size={22} strokeWidth={1.9} />}
            </span>
            <span className="kwb-brand-name" title={brandTitle}>{brandTitle}</span>
            {brandSubtitle && <span className="kwb-brand-tag">{brandSubtitle}</span>}
          </div>
        </div>

        {topBarCenter && <div className="kwb-topbar-center">{topBarCenter}</div>}

        <div className="kwb-topbar-right" inert={mobileNavOpen}>
          {onSkinChange && (
            <div
              ref={palette}
              className="kwb-palette"
              onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setPaletteOpen(false);
              }}
            >
              <button
                type="button"
                ref={paletteTrigger}
                aria-label="切换配色"
                aria-expanded={paletteOpen}
                title={`切换配色 · ${KAIWU_FROZEN_SKIN_CATALOG[skin].name}`}
                className="kwb-btn kwb-btn--ghost kwb-btn--icon"
                onClick={() => setPaletteOpen(open => !open)}
              >
                <Palette size={16} aria-hidden="true" />
              </button>
              {paletteOpen && (
                <div className="kwb-skin-picker" role="group" aria-label="配色">
                  {KAIWU_FROZEN_SKINS.map((skinId) => {
                    const meta = KAIWU_FROZEN_SKIN_CATALOG[skinId];
                    const isActive = skinId === skin;
                    return (
                      <button
                        key={skinId}
                        type="button"
                        aria-pressed={isActive}
                        aria-label={meta.name}
                        className={cx('kwb-skin-btn', isActive && 'kwb-skin-btn--active')}
                        onClick={() => {
                          onSkinChange(skinId);
                          setPaletteOpen(false);
                          paletteTrigger.current?.focus();
                        }}
                      >
                        <span className="kwb-skin-picker-dot" data-skin-swatch={skinId} aria-hidden="true" />
                        <span>{meta.name}</span>
                        {isActive && <Check size={14} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {onThemeChange && (
            <button
              type="button"
              className="kwb-btn kwb-btn--ghost kwb-btn--icon"
              data-kw-theme-toggle=""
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
              className="kwb-btn kwb-btn--ghost kwb-btn--icon"
              aria-label="打开 EU 3.0 实时合成透视"
              title="查看装配依据"
              aria-haspopup="dialog"
              onClick={() => setInspectorOpen(true)}
            >
              <Layers size={15} aria-hidden="true" />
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
              ref={sidebar}
              inert={mobile && !mobileNavOpen}
              className={cx('kwb-sidebar', mobileNavOpen && 'kwb-sidebar--mobile-open')}
              aria-label="应用侧边栏"
              onClick={() => mobileNavOpen && setMobileNavOpen(false)}
            >
              {navRail}
            </aside>
          </>
        )}
        <main className="kwb-main" inert={mobileNavOpen}>
          <div className="kwb-main-inner">{children}</div>
        </main>
      </div>

      {drawer}

      {showEuInspectorTrigger && (
        <Eu3InspectorDrawer
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          projection={euProjection}
          inspectorMeta={inspectorMeta}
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
