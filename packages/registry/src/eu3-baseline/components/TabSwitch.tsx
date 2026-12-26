import { useRef, type KeyboardEvent } from 'react';
import type { TabSwitchProps } from '../types.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function TabSwitch({
  options,
  value,
  onChange,
  size = 'md',
  ariaLabel = '视图切换',
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: TabSwitchProps) {
  const euAttrs = useRegisterEu3Component(
    'TabSwitch',
    { euId, euLabel: euLabel ?? ariaLabel, euEvidence, euMutability, euLevel, euMetaSlot },
    ariaLabel,
  );

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const enabledIndices = options
      .map((opt, idx) => (opt.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    const pos = enabledIndices.indexOf(currentIndex);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = enabledIndices[(pos + 1) % enabledIndices.length] ?? null;
    } else if (event.key === 'ArrowLeft') {
      nextIndex =
        enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length] ?? null;
    } else if (event.key === 'Home') {
      nextIndex = enabledIndices[0] ?? null;
    } else if (event.key === 'End') {
      nextIndex = enabledIndices[enabledIndices.length - 1] ?? null;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetOption = options[nextIndex];
      if (targetOption) {
        onChange(targetOption.value);
        tabRefs.current[nextIndex]?.focus();
      }
    }
  };

  return (
    <div
      {...euAttrs}
      className={`kwb-tabs${size === 'sm' ? ' kwb-tabs--sm' : ''}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((option, index) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={option.disabled}
            className={`kwb-tab${isActive ? ' kwb-tab--active' : ''}`}
            onClick={() => !option.disabled && onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            {option.icon && (
              <span className="kwb-btn-icon" aria-hidden="true">
                {option.icon}
              </span>
            )}
            <span>{option.label}</span>
            {option.count !== undefined && (
              <span className="kwb-tab-count">{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const EuTabSwitch = TabSwitch;
