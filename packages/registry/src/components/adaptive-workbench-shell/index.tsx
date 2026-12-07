import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderKanban,
  Layers,
  Menu,
  Sliders,
  X,
} from 'lucide-react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface ShellNavItem {
  id: string;
  label: string;
  icon: 'overview' | 'layers' | 'projects' | 'telemetry' | 'settings';
}

export interface AdaptiveWorkbenchShellProps {
  euId?: string;
  railExpandedPx?: number;
  railCollapsedPx?: number;
  proximityGain?: number;
  title?: string;
  navItems?: ShellNavItem[];
  defaultCollapsed?: boolean;
  reducedMotion?: boolean;
  children?: React.ReactNode;
}

const DEFAULT_NAV: ShellNavItem[] = [
  { id: 'overview', label: '总览舞台', icon: 'overview' },
  { id: 'layers', label: '语义骨架', icon: 'layers' },
  { id: 'projects', label: '组件资产', icon: 'projects' },
  { id: 'telemetry', label: '门禁遥测', icon: 'telemetry' },
  { id: 'settings', label: '运行配置', icon: 'settings' },
];

const DOCK_RADIUS = 108;

function renderIcon(kind: ShellNavItem['icon']): React.ReactElement {
  switch (kind) {
    case 'layers':
      return <Layers size={17} aria-hidden="true" />;
    case 'projects':
      return <FolderKanban size={17} aria-hidden="true" />;
    case 'telemetry':
      return <Activity size={17} aria-hidden="true" />;
    case 'settings':
      return <Sliders size={17} aria-hidden="true" />;
    default:
      return <Compass size={17} aria-hidden="true" />;
  }
}

export function AdaptiveWorkbenchShell({
  euId = 'eu_adaptive_workbench_shell',
  railExpandedPx = 224,
  railCollapsedPx = 64,
  proximityGain = 0.34,
  title = 'Kaiwu Workbench',
  navItems = DEFAULT_NAV,
  defaultCollapsed = false,
  reducedMotion: reducedMotionProp,
  children,
}: AdaptiveWorkbenchShellProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [activeNav, setActiveNav] = useState(navItems[0]?.id ?? 'overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isNarrow, setIsNarrow] = useState(false);
  const [dockMetrics, setDockMetrics] = useState<Record<string, { scale: number; shift: number }>>({});

  const shellRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);

  const safeExpanded = clamp(Number(railExpandedPx) || 224, 200, 260);
  const safeCollapsed = clamp(Number(railCollapsedPx) || 64, 58, 72);
  const safeGain = clamp(Number(proximityGain) || 0, 0, 0.38);

  useEffect(() => {
    const updateWidth = () => {
      const w = shellRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
      setIsNarrow(w < 680);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined' && shellRef.current) {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(shellRef.current);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const resetProximity = () => {
    setDockMetrics({});
  };

  // Code XR proximity magnification formula: dockRadius=108, Math.hypot(dx*1.8, dy), smoothstep gain
  const handleRailPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reducedMotion || safeGain <= 0 || isNarrow) {
      return;
    }
    const next: Record<string, { scale: number; shift: number }> = {};
    for (const item of navItems) {
      const el = itemRefs.current[item.id];
      if (!el) continue;
      const box = el.getBoundingClientRect();
      const cx = (box.left + box.right) / 2;
      const cy = (box.top + box.bottom) / 2;
      const dx = e.clientX - cx;
      const dy = cy - e.clientY;
      const near = Math.max(0, 1 - Math.hypot(dx * 1.8, dy) / DOCK_RADIUS);
      const gain = near * near * (3 - 2 * near);
      if (gain > 0.001) {
        next[item.id] = {
          scale: Number((1 + safeGain * gain).toFixed(4)),
          shift: Number((clamp(dy / 36, -1, 1) * gain * 7).toFixed(2)),
        };
      }
    }
    setDockMetrics(next);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    requestAnimationFrame(() => mobileToggleRef.current?.focus());
  };

  const currentRailW = collapsed ? safeCollapsed : safeExpanded;

  const renderNavList = (mobile: boolean) => (
    <nav
      aria-label="主工作区导航"
      onPointerMove={mobile ? undefined : handleRailPointerMove}
      onPointerLeave={mobile ? undefined : resetProximity}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
      }}
    >
      {navItems.map((item) => {
        const active = item.id === activeNav;
        const metric = mobile ? undefined : dockMetrics[item.id];
        const scale = metric?.scale ?? 1;
        const shift = metric?.shift ?? 0;
        return (
          <button
            key={item.id}
            ref={(el) => {
              if (!mobile) itemRefs.current[item.id] = el;
            }}
            type="button"
            aria-current={active ? 'page' : undefined}
            aria-label={item.label}
            data-dock-scale={scale.toFixed(4)}
            onClick={() => {
              setActiveNav(item.id);
              if (mobile) closeDrawer();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: !mobile && collapsed ? 'center' : 'flex-start',
              gap: !mobile && collapsed ? 0 : 10,
              width: '100%',
              minHeight: 40,
              padding: !mobile && collapsed ? '0 8px' : '0 12px',
              borderRadius: 'var(--kw-radius-md)',
              border: `1px solid ${active ? 'var(--kw-accent)' : 'transparent'}`,
              background: active ? 'var(--kw-accent)' : 'transparent',
              color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transform: `translateY(${shift}px) scale(${scale})`,
              transformOrigin: 'left center',
              transition: reducedMotion ? 'none' : 'transform 135ms cubic-bezier(0.22, 0.72, 0.22, 1), background 160ms ease',
            }}
          >
            <span style={{ flexShrink: 0, display: 'inline-flex' }}>{renderIcon(item.icon)}</span>
            {(mobile || !collapsed) && (
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div
      ref={shellRef}
      data-eu-id={euId}
      data-rail-collapsed={collapsed ? 'true' : 'false'}
      data-active-route={activeNav}
      className="kw-root"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: '100%',
        height: 440,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-bg)',
        overflow: 'hidden',
        display: isNarrow ? 'flex' : 'grid',
        flexDirection: isNarrow ? 'column' : undefined,
        gridTemplateColumns: isNarrow ? undefined : `${currentRailW}px minmax(0, 1fr)`,
        transition: reducedMotion ? 'none' : 'grid-template-columns 280ms var(--kw-ease-standard)',
      }}
    >
      {isNarrow ? (
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 12px',
            borderBottom: '1px solid var(--kw-border)',
            background: 'var(--kw-surface)',
            flexShrink: 0,
          }}
        >
          <button
            ref={mobileToggleRef}
            type="button"
            aria-label="打开导航抽屉"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
            style={{
              width: 34,
              height: 34,
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Menu size={16} aria-hidden="true" />
          </button>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{title}</span>
          <span style={{ fontSize: 11, fontFamily: 'var(--kw-font-mono)', color: 'var(--kw-ink-muted)' }}>
            {activeNav}
          </span>
        </header>
      ) : (
        <aside
          aria-label="工作台侧边导轨"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            padding: 10,
            borderRight: '1px solid var(--kw-border)',
            background: 'var(--kw-surface)',
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', gap: 6, minHeight: 34 }}>
            {!collapsed && (
              <strong style={{ fontSize: 13, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {title}
              </strong>
            )}
            <button
              type="button"
              aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
              aria-expanded={!collapsed}
              onClick={() => {
                resetProximity();
                setCollapsed((v) => !v);
              }}
              style={{
                width: 30,
                height: 30,
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-surface-elevated)',
                color: 'var(--kw-ink)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {collapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
            </button>
          </div>
          {renderNavList(false)}
        </aside>
      )}

      {isNarrow && drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="移动导航抽屉"
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeDrawer();
          }}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 30,
            display: 'flex',
            background: 'rgba(9, 11, 16, 0.48)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrawer();
          }}
        >
          <div
            style={{
              width: 'min(240px, 82%)',
              height: '100%',
              padding: 12,
              background: 'var(--kw-surface)',
              borderRight: '1px solid var(--kw-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: 'var(--kw-shadow-md)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 13 }}>{title}</strong>
              <button
                type="button"
                aria-label="关闭导航抽屉"
                onClick={closeDrawer}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: 'var(--kw-surface-elevated)',
                  color: 'var(--kw-ink)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            {renderNavList(true)}
          </div>
        </div>
      )}

      <main
        data-independent-scroll="true"
        tabIndex={0}
        aria-label="工作台独立滚动主舞台"
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {children ?? (
          <>
            <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  {navItems.find((n) => n.id === activeNav)?.label ?? '总览舞台'}
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--kw-ink-muted)' }}>
                  独立滚动主舞台 · 侧栏邻近增益 {Math.round(safeGain * 100)}%
                </p>
              </div>
              <span
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  border: '1px solid var(--kw-border)',
                  background: 'var(--kw-surface)',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 11,
                }}
              >
                ROUTE: {activeNav.toUpperCase()}
              </span>
            </header>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
              {[
                { label: '活跃规则集', val: '16 / 16' },
                { label: '活跃 WebGL 上下文', val: '1 MAX' },
                { label: '窄屏断点溢出', val: '0 px' },
                { label: '契约修订版本', val: 'v3.5.0' },
              ].map((card) => (
                <div
                  key={card.label}
                  style={{
                    padding: 14,
                    borderRadius: 'var(--kw-radius-md)',
                    border: '1px solid var(--kw-border)',
                    background: 'var(--kw-surface)',
                  }}
                >
                  <div style={{ fontSize: 12, color: 'var(--kw-ink-muted)' }}>{card.label}</div>
                  <div style={{ marginTop: 6, fontSize: 20, fontWeight: 800, fontFamily: 'var(--kw-font-mono)' }}>
                    {card.val}
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                padding: 14,
                minHeight: 260,
                borderRadius: 'var(--kw-radius-md)',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <strong style={{ fontSize: 13 }}>滚动隔离工作区流</strong>
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--kw-radius-sm)',
                    border: '1px solid var(--kw-border)',
                    background: 'var(--kw-surface-elevated)',
                    fontSize: 12,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span>任务槽位 #{idx + 1} · {activeNav}</span>
                  <span style={{ fontFamily: 'var(--kw-font-mono)', color: 'var(--kw-ink-muted)' }}>READY</span>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default AdaptiveWorkbenchShell;
