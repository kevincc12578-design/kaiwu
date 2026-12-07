import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Command, CornerDownLeft, Search, X } from 'lucide-react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface CommandItem {
  id: string;
  label: string;
  group: string;
  shortcut: string;
}

export interface CommandPaletteProps {
  euId?: string;
  blurPx?: number;
  maxItems?: number;
  showShortcuts?: boolean;
  items?: CommandItem[];
  defaultOpen?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  onSelectCommand?: (item: CommandItem) => void;
}

const DEFAULT_COMMANDS: CommandItem[] = [
  { id: 'cmd-verify', label: '运行实机门禁证伪', group: '工作流', shortcut: '⌘⇧V' },
  { id: 'cmd-export', label: '导出单文件离线 HTML', group: '编译', shortcut: '⌘E' },
  { id: 'cmd-patch', label: '回写局部 EU 契约补丁', group: '契约', shortcut: '⌘S' },
  { id: 'cmd-theme', label: '切换宣纸 / 炭墨双模', group: '外观', shortcut: '⌘T' },
  { id: 'cmd-3d', label: '切换 3D 降级静态视图', group: '渲染', shortcut: '⌘G' },
  { id: 'cmd-focus', label: '定位当前选中节点', group: '导航', shortcut: '⌘L' },
  { id: 'cmd-tokens', label: '复制 CSS Token 变量表', group: '样式', shortcut: '⌘⇧C' },
  { id: 'cmd-a11y', label: '检视键盘焦点回路', group: '无障碍', shortcut: '⌘⇧A' },
  { id: 'cmd-scroll', label: '跳转至滚动叙事章节', group: '导航', shortcut: '⌘J' },
  { id: 'cmd-reset', label: '恢复物理预设默认值', group: '参数', shortcut: '⌘0' },
];

export function CommandPalette({
  euId = 'eu_command_palette',
  blurPx = 12,
  maxItems = 6,
  showShortcuts = true,
  items = DEFAULT_COMMANDS,
  defaultOpen = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  onSelectCommand,
}: CommandPaletteProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [lastExecuted, setLastExecuted] = useState<string>('就绪');

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const listId = useId();

  const safeBlur = clamp(Number(blurPx) || 0, 0, 24);
  const safeMax = Math.round(clamp(Number(maxItems) || 6, 4, 10));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = q
      ? items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.group.toLowerCase().includes(q),
        )
      : items;
    return matched.slice(0, safeMax);
  }, [items, query, safeMax]);

  const closeAndRestoreFocus = () => {
    setOpen(false);
    setQuery('');
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  const executeItem = (item: CommandItem) => {
    setLastExecuted(item.label);
    onSelectCommand?.(item);
    closeAndRestoreFocus();
  };

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex((prev) => (filtered.length === 0 ? 0 : Math.min(prev, filtered.length - 1)));
  }, [filtered.length]);

  const handleDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeAndRestoreFocus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
      );
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      executeItem(filtered[activeIndex]!);
    }
  };

  return (
    <div
      data-eu-id={euId}
      data-state={open ? 'open' : 'closed'}
      data-last-command={lastExecuted}
      className="kw-root"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: '100%',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        color: 'var(--kw-ink)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span
            style={{
              width: 32,
              height: 32,
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--kw-accent)',
              flexShrink: 0,
            }}
          >
            <Command size={16} aria-hidden="true" />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3 }}>全局命令面板</div>
            <div
              style={{
                fontSize: 12,
                color: 'var(--kw-ink-muted)',
                fontFamily: 'var(--kw-font-mono)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              状态：{lastExecuted}
            </div>
          </div>
        </div>

        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            color: 'var(--kw-ink)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            transition: reducedMotion ? 'none' : 'border-color 160ms ease, transform 160ms ease',
          }}
        >
          <Search size={14} aria-hidden="true" />
          <span>打开命令</span>
          {showShortcuts && (
            <kbd
              style={{
                padding: '2px 6px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                fontFamily: 'var(--kw-font-mono)',
                fontSize: 11,
                color: 'var(--kw-ink-muted)',
              }}
            >
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      {open && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAndRestoreFocus();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: '12vh 12px 16px',
            background: lowGpu ? 'rgba(9, 11, 16, 0.72)' : 'rgba(9, 11, 16, 0.48)',
            backdropFilter: lowGpu ? 'none' : `blur(${safeBlur}px)`,
            WebkitBackdropFilter: lowGpu ? 'none' : `blur(${safeBlur}px)`,
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onKeyDown={handleDialogKeyDown}
            style={{
              width: '100%',
              maxWidth: 480,
              borderRadius: 'var(--kw-radius-lg)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              boxShadow: 'var(--kw-shadow-lg)',
              overflow: 'hidden',
              transition: reducedMotion ? 'none' : 'transform 180ms var(--kw-ease-standard)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 14px',
                borderBottom: '1px solid var(--kw-border)',
              }}
            >
              <Search size={16} aria-hidden="true" style={{ color: 'var(--kw-ink-muted)', flexShrink: 0 }} />
              <span id={titleId} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
                命令面板搜索
              </span>
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-label="筛选命令"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="输入命令关键词..."
                style={{
                  flex: 1,
                  minWidth: 0,
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--kw-ink)',
                  fontSize: 14,
                  outline: 'none',
                }}
              />
              <button
                type="button"
                aria-label="关闭命令面板"
                onClick={closeAndRestoreFocus}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: 'var(--kw-surface)',
                  color: 'var(--kw-ink-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            <ul
              id={listId}
              role="listbox"
              aria-label="可用命令"
              style={{
                listStyle: 'none',
                margin: 0,
                padding: 8,
                maxHeight: 320,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {filtered.length === 0 ? (
                <li style={{ padding: '16px 12px', textAlign: 'center', fontSize: 13, color: 'var(--kw-ink-muted)' }}>
                  未匹配到相关命令
                </li>
              ) : (
                filtered.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <li key={item.id} role="option" aria-selected={isActive}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeItem(item)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '9px 12px',
                          borderRadius: 'var(--kw-radius-md)',
                          border: '1px solid transparent',
                          background: isActive ? 'var(--kw-accent)' : 'transparent',
                          color: isActive ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                          fontSize: 13,
                          fontWeight: 500,
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span style={{ opacity: 0.72, fontSize: 11, fontFamily: 'var(--kw-font-mono)' }}>
                            {item.group}
                          </span>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.label}
                          </span>
                        </span>
                        {showShortcuts && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontFamily: 'var(--kw-font-mono)',
                              fontSize: 11,
                              opacity: isActive ? 0.95 : 0.7,
                              flexShrink: 0,
                            }}
                          >
                            {item.shortcut}
                            {isActive && <CornerDownLeft size={12} aria-hidden="true" />}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

export default CommandPalette;
