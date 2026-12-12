import React, { useEffect, useState } from 'react';
import { useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export type GroupTone = 'cobalt' | 'emerald' | 'amber';

export interface TabGroupBarProps {
  euId?: string;
  defaultGrouped?: boolean;
  groupTone?: GroupTone;
  reducedMotion?: boolean;
}

const TONE_MAP: Record<GroupTone, { bg: string; border: string; ink: string }> = {
  cobalt: { bg: '#2563eb', border: '#60a5fa', ink: '#ffffff' },
  emerald: { bg: '#059669', border: '#34d399', ink: '#ffffff' },
  amber: { bg: '#d97706', border: '#fbbf24', ink: '#ffffff' },
};

const TABS = [
  { id: 'q4', title: 'Q4 moodboard', host: 'moodboard.app/q4', groupable: false },
  { id: 'kyoto-1', title: 'Kyoto autumn', host: 'japan-guide.com', groupable: true },
  { id: 'kyoto-2', title: 'Rail pass', host: 'jrpass.com/routes', groupable: true },
  { id: 'kyoto-3', title: 'Hotel map', host: 'maps.arden.studio', groupable: true },
  { id: 'kyoto-4', title: '35mm film', host: 'film.tokyo/stock', groupable: true },
] as const;

export function TabGroupBar({
  euId = 'eu_tab_group_bar',
  defaultGrouped = false,
  groupTone = 'cobalt',
  reducedMotion: reducedMotionProp,
}: TabGroupBarProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const [selectedIds, setSelectedIds] = useState<string[]>(['kyoto-3', 'kyoto-4']);
  const [groupedIds, setGroupedIds] = useState<string[]>(() => (defaultGrouped ? ['kyoto-1', 'kyoto-2', 'kyoto-3', 'kyoto-4'] : ['kyoto-1', 'kyoto-2']));
  const [collapsed, setCollapsed] = useState<boolean>(defaultGrouped);
  const [activeTabId, setActiveTabId] = useState<string>('q4');

  useEffect(() => {
    setCollapsed(defaultGrouped);
    setGroupedIds(defaultGrouped ? ['kyoto-1', 'kyoto-2', 'kyoto-3', 'kyoto-4'] : ['kyoto-1', 'kyoto-2']);
    setSelectedIds(defaultGrouped ? [] : ['kyoto-3', 'kyoto-4']);
  }, [defaultGrouped]);

  const tone = TONE_MAP[groupTone] ?? TONE_MAP.cobalt;
  const groupedSet = new Set(groupedIds);
  const ungroupedTabs = TABS.filter((t) => !groupedSet.has(t.id));
  const groupedTabs = TABS.filter((t) => groupedSet.has(t.id));
  const activeTab = TABS.find((t) => t.id === activeTabId) ?? TABS[0]!;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const groupSelected = () => {
    if (selectedIds.length === 0) return;
    setGroupedIds((prev) => Array.from(new Set([...prev, ...selectedIds])));
    setSelectedIds([]);
    setCollapsed(true);
  };

  const handleKeyDown: React.KeyboardEventHandler<HTMLElement> = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      groupSelected();
    }
  };

  return (
    <section
      data-eu-id={euId}
      data-collapsed={collapsed ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      onKeyDown={handleKeyDown}
      className="kw-root"
      aria-label="浏览器多标签归组交互条"
      style={{
        width: '100%',
        maxWidth: 500,
        boxSizing: 'border-box',
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid #27272a',
        background: '#111114',
        color: '#f4f4f5',
        fontFamily: 'var(--kw-font-sans)',
        overflow: 'hidden',
      }}
    >
      {/* Top tab strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          padding: '10px 12px',
          background: '#18181b',
          borderBottom: '1px solid #27272a',
        }}
      >
        {/* Group pill */}
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 10px',
            borderRadius: 999,
            border: `1px solid ${tone.border}`,
            background: tone.bg,
            color: tone.ink,
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
          }}
        >
          <span>Japan trip</span>
          <span
            style={{
              minWidth: 18,
              height: 18,
              paddingInline: 5,
              borderRadius: 999,
              background: 'rgba(0,0,0,0.24)',
              display: 'inline-grid',
              placeItems: 'center',
              fontSize: 11,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {groupedTabs.length}
          </span>
        </button>

        {!collapsed && groupedTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTabId(tab.id)}
            style={{
              padding: '5px 9px',
              borderRadius: 7,
              border: `1px solid ${tone.border}`,
              background: activeTabId === tab.id ? '#27272a' : 'rgba(37, 99, 235, 0.16)',
              color: '#f4f4f5',
              fontSize: 12,
              fontWeight: 500,
              cursor: 'pointer',
              transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}, opacity 180ms ease`,
            }}
          >
            {tab.title}
          </button>
        ))}

        {ungroupedTabs.map((tab) => {
          const isSelected = selectedIds.includes(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setActiveTabId(tab.id);
                if (tab.groupable) toggleSelect(tab.id);
              }}
              style={{
                padding: '5px 9px',
                borderRadius: 7,
                border: isSelected ? '1.5px solid #34d399' : '1px solid #3f3f46',
                background: isSelected ? 'rgba(16, 185, 129, 0.18)' : activeTabId === tab.id ? '#27272a' : '#18181b',
                color: '#f4f4f5',
                fontSize: 12,
                fontWeight: isSelected ? 600 : 500,
                cursor: 'pointer',
                transform: isSelected ? 'translateY(-1px)' : 'translateY(0)',
                transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}, border-color 160ms ease, background-color 160ms ease`,
              }}
            >
              {tab.title}
            </button>
          );
        })}
      </div>

      {/* Omnibox + action bar */}
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '7px 11px',
            borderRadius: 999,
            background: '#18181b',
            border: '1px solid #27272a',
            fontSize: 12,
            color: '#a1a1aa',
          }}
        >
          <span style={{ fontFamily: 'var(--kw-font-mono)' }}>{activeTab.host}</span>
          <span>24 references</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 34 }}>
          <span style={{ fontSize: 12.5, color: '#a1a1aa' }}>
            {selectedIds.length > 0
              ? `${selectedIds.length} ${selectedIds.length === 1 ? 'tab' : 'tabs'} selected`
              : `${groupedTabs.length} tabs in Japan trip`}
          </span>
          <div style={{ display: 'inline-flex', gap: 6 }}>
            {selectedIds.length > 0 ? (
              <button
                type="button"
                onClick={groupSelected}
                style={{
                  padding: '5px 12px',
                  borderRadius: 999,
                  border: `1px solid ${tone.border}`,
                  background: tone.bg,
                  color: tone.ink,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Group ⌘G
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setGroupedIds(['kyoto-1', 'kyoto-2']);
                  setSelectedIds(['kyoto-3', 'kyoto-4']);
                  setCollapsed(false);
                }}
                style={{
                  padding: '5px 11px',
                  borderRadius: 999,
                  border: '1px solid #3f3f46',
                  background: '#27272a',
                  color: '#f4f4f5',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Reset selection
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
