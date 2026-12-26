import { Lock, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { NavRailProps } from '../types.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function NavRail({
  groups,
  activeId,
  onSelect,
  collapsed = false,
  onToggleCollapse,
  footer,
  ariaLabel = '主导航',
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: NavRailProps) {
  const euAttrs = useRegisterEu3Component(
    'NavRail',
    { euId, euLabel: euLabel ?? ariaLabel, euEvidence, euMutability, euLevel, euMetaSlot },
    ariaLabel,
  );

  return (
    <nav
      {...euAttrs}
      aria-label={ariaLabel}
      className={`kwb-nav-rail${collapsed ? ' kwb-nav-rail--collapsed' : ''}`}
    >
      <div className="kwb-nav-groups">
        {groups.map((group) => (
          <div key={group.id} className="kwb-nav-group" role="group" aria-label={group.label}>
            <div className="kwb-nav-group-label" title={group.label}>
              {collapsed ? group.label.slice(0, 2) : group.label}
            </div>
            {group.items.map((item) => {
              const isActive = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  aria-current={isActive ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`kwb-nav-item${isActive ? ' kwb-nav-item--active' : ''}`}
                  onClick={() => !item.disabled && onSelect(item.id)}
                >
                  {item.icon && (
                    <span className="kwb-nav-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  {!collapsed && <span className="kwb-nav-label">{item.label}</span>}
                  {!collapsed && item.locked && (
                    <Lock
                      size={12}
                      className="kwb-nav-lock-icon"
                      aria-label="锁区受保护"
                    />
                  )}
                  {!collapsed && item.badge !== undefined && (
                    <span
                      className={`kwb-nav-badge${item.tone ? ` kwb-nav-badge--${item.tone}` : ''}`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {(footer || onToggleCollapse) && (
        <div className="kwb-nav-footer">
          {!collapsed && footer}
          {onToggleCollapse && (
            <button
              type="button"
              className="kwb-nav-item"
              aria-label={collapsed ? '展开左侧导航' : '折叠左侧导航'}
              onClick={onToggleCollapse}
            >
              <span className="kwb-nav-icon" aria-hidden="true">
                {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
              </span>
              {!collapsed && <span className="kwb-nav-label">折叠导航</span>}
            </button>
          )}
        </div>
      )}
    </nav>
  );
}

export const EuNavRail = NavRail;
